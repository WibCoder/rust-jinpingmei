//! 在独立状态里替换或删去一条指令，让后文原指令逐条通过同一组状态机检查与合卷终审。
use crate::{Event, Journey, SceneRef, State, TraceError};

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Verdict {
    Rejected(String),
    Conflict(TraceError),
    Unfinished(String),
    Consistent,
}

impl Verdict {
    pub fn kind(&self) -> &'static str {
        match self {
            Self::Rejected(_) => "reject",
            Self::Conflict(_) => "conflict",
            Self::Unfinished(_) => "unfinished",
            Self::Consistent => "ok",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Rehearsal {
    pub at: SceneRef,
    pub original: Event,
    pub source: &'static str,
    pub before: State,
    pub after: State,
    pub followed: usize,
    pub verdict: Verdict,
}

impl Journey {
    /// 替换第 `number` 回第 `scene` 幕第 `step` 条指令；传 `None` 表示删去这一步。
    /// 幕与幕内指令序号均从 1 开始，越界返回 `None`。
    pub fn rehearse(
        &self,
        number: u16,
        scene: usize,
        step: usize,
        replacement: Option<Event>,
    ) -> Option<Rehearsal> {
        let record = self.record(number)?;
        let s_idx = scene.checked_sub(1)?;
        let frame = record.frames.get(s_idx)?;
        let idx = step.checked_sub(1)?;
        let &(original, source) = frame.scene.events.get(idx)?;
        let before = self.state_before_event(number, scene, step)?;
        let mut after = before.clone();
        let local = match replacement {
            Some(event) => after.act(event),
            None => Ok(()),
        };
        let mut followed = 0;
        let verdict = match local {
            Err(why) => Verdict::Rejected(why),
            Ok(()) => {
                let mut future = after.clone();
                let mut conflict = None;
                'chapters: for r in &self.records {
                    if r.chapter.number < number {
                        continue;
                    }
                    for (i, f) in r.frames.iter().enumerate() {
                        let s_no = i + 1;
                        if r.chapter.number == number && s_no < scene {
                            continue;
                        }
                        let from = if r.chapter.number == number && s_no == scene {
                            step
                        } else {
                            0
                        };
                        for (offset, &(ev, code)) in f.scene.events[from..].iter().enumerate() {
                            if let Err(reason) = future.act(ev) {
                                conflict = Some(TraceError {
                                    chapter: r.chapter.number,
                                    part: r.chapter.part(),
                                    part_chapter: r.chapter.part_chapter(),
                                    scene: s_no,
                                    step: from + offset + 1,
                                    code,
                                    reason,
                                });
                                break 'chapters;
                            }
                            followed += 1;
                        }
                    }
                }
                match conflict {
                    Some(err) => Verdict::Conflict(err),
                    None => match future.finish() {
                        Ok(()) => Verdict::Consistent,
                        Err(why) => Verdict::Unfinished(why),
                    },
                }
            }
        };
        Some(Rehearsal {
            at: SceneRef {
                number,
                part: record.chapter.part(),
                part_chapter: record.chapter.part_chapter(),
                scene,
                place: frame.scene.place,
            },
            original,
            source,
            before,
            after,
            followed,
            verdict,
        })
    }
}
