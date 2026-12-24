//! 从已通过校验的事件建索引：伏笔起讫与地点坐标，幕末快照之外保留同一幕内的因果轨迹。
use crate::{Event, State};
use std::fmt;

#[derive(Clone, Copy, Debug, Eq, PartialEq, Ord, PartialOrd)]
pub struct SceneRef {
    pub number: u16,
    pub part: u8,
    pub part_chapter: u8,
    pub scene: usize,
    pub place: &'static str,
}

impl fmt::Display for SceneRef {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            f,
            "第{}卷第{}回（总第{}回）第{}幕 · {}",
            self.part, self.part_chapter, self.number, self.scene, self.place
        )
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct StoryThread {
    pub name: &'static str,
    pub start: SceneRef,
    pub resolution: Option<(SceneRef, &'static str)>,
}

#[derive(Debug, Default)]
pub(crate) struct Index {
    pub threads: Vec<StoryThread>,
    pub deaths: Vec<(SceneRef, crate::Person)>,
}

impl Index {
    pub fn apply(&mut self, at: SceneRef, event: Event, state: &mut State) -> Result<(), String> {
        let died = match event {
            Event::害命(_, victim, _) | Event::自裁(victim, _) => Some(victim),
            Event::索命(_, target, _) => Some(target),
            Event::转身(who, _, to) if to.is_death() => Some(who),
            _ => None,
        };
        state.act(event)?;
        match event {
            Event::起因(name) => self.threads.push(StoryThread {
                name,
                start: at,
                resolution: None,
            }),
            Event::了结(name, how) => {
                if let Some(open) = self
                    .threads
                    .iter_mut()
                    .rev()
                    .find(|t| t.name == name && t.resolution.is_none())
                {
                    open.resolution = Some((at, how));
                }
            }
            _ => {}
        }
        if let Some(who) = died {
            self.deaths.push((at, who));
        }
        Ok(())
    }
}
