//! 全书重放：把十卷百回逐幕喂给同一台状态机，留下每幕末局面快照与索引。
use crate::index::Index;
use crate::{Chapter, Event, Scene, SceneRef, State, StoryThread};
use std::fmt;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TraceError {
    pub chapter: u16,
    pub part: u8,
    pub part_chapter: u8,
    pub scene: usize,
    pub step: usize,
    pub code: &'static str,
    pub reason: String,
}

impl fmt::Display for TraceError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            f,
            "总第{}回（第{}卷第{}回）第{}幕第{}条 {} · {}",
            self.chapter, self.part, self.part_chapter, self.scene, self.step, self.code, self.reason
        )
    }
}

impl std::error::Error for TraceError {}

#[derive(Debug)]
pub struct Frame {
    pub scene: &'static Scene,
    /// 本幕最后一条指令执行完毕后的局面。
    pub state: State,
}

#[derive(Debug)]
pub struct Record {
    pub chapter: &'static Chapter,
    pub frames: Vec<Frame>,
}

#[derive(Debug)]
pub struct Journey {
    index: Index,
    pub records: Vec<Record>,
    pub end: State,
}

impl Journey {
    pub fn replay(volumes: &'static [&'static [Chapter]]) -> Result<Self, TraceError> {
        let mut index = Index::default();
        let mut state = State::default();
        let mut records = Vec::new();
        for volume in volumes {
            for chapter in volume.iter() {
                let number = chapter.number;
                let part = chapter.part();
                let part_chapter = chapter.part_chapter();
                let at_error = |scene: usize, step: usize, code: &'static str, reason: String| {
                    TraceError {
                        chapter: number,
                        part,
                        part_chapter,
                        scene,
                        step,
                        code,
                        reason,
                    }
                };
                if number as usize != records.len() + 1 || chapter.scenes.is_empty() {
                    return Err(at_error(
                        0,
                        0,
                        "开回",
                        "总回次必须从 1 到 100 连续递增且每回至少一幕".into(),
                    ));
                }
                let mut frames = Vec::new();
                for (idx, scene) in chapter.scenes.iter().enumerate() {
                    if scene.events.is_empty() {
                        return Err(at_error(idx + 1, 0, "空幕", "每幕至少须有一条指令".into()));
                    }
                    let at = SceneRef {
                        number,
                        part,
                        part_chapter,
                        scene: idx + 1,
                        place: scene.place,
                    };
                    for (ei, &(event, code)) in scene.events.iter().enumerate() {
                        index
                            .apply(at, event, &mut state)
                            .map_err(|reason| at_error(idx + 1, ei + 1, code, reason))?;
                    }
                    frames.push(Frame {
                        scene,
                        state: state.clone(),
                    });
                }
                records.push(Record { chapter, frames });
            }
        }
        Ok(Self { index, records, end: state })
    }

    pub fn record(&self, number: u16) -> Option<&Record> {
        self.records.get(number.checked_sub(1)? as usize)
    }

    pub fn after(&self, number: u16) -> Option<&State> {
        self.record(number)?.frames.last().map(|f| &f.state)
    }

    /// 第 number 回开场前的局面（第 1 回开场前为 State::default()）。
    pub fn before(&self, number: u16) -> State {
        if number <= 1 {
            State::default()
        } else {
            self.after(number - 1).cloned().unwrap_or_default()
        }
    }

    pub fn finish(&self) -> Result<(), String> {
        self.end.finish()
    }

    pub fn threads(&self) -> &[StoryThread] {
        &self.index.threads
    }

    pub fn deaths(&self) -> &[(SceneRef, crate::Person)] {
        &self.index.deaths
    }

    pub fn events(&self) -> impl Iterator<Item = (SceneRef, Event, &'static str)> + '_ {
        self.records.iter().flat_map(|r| {
            r.frames.iter().enumerate().flat_map(move |(idx, f)| {
                let at = SceneRef {
                    number: r.chapter.number,
                    part: r.chapter.part(),
                    part_chapter: r.chapter.part_chapter(),
                    scene: idx + 1,
                    place: f.scene.place,
                };
                f.scene.events.iter().map(move |&(ev, code)| (at, ev, code))
            })
        })
    }

    /// 计算某回内指定幕第几条之前的局面。
    pub fn state_before_event(&self, number: u16, scene: usize, step: usize) -> Option<State> {
        let record = self.record(number)?;
        let s_idx = scene.checked_sub(1)?;
        let frame = record.frames.get(s_idx)?;
        let idx = step.checked_sub(1)?;
        if idx >= frame.scene.events.len() {
            return None;
        }
        let mut state = match s_idx.checked_sub(1) {
            Some(prev) => record.frames[prev].state.clone(),
            None => self.before(number),
        };
        for &(ev, _) in &frame.scene.events[..idx] {
            state.act(ev).ok()?;
        }
        Some(state)
    }
}
