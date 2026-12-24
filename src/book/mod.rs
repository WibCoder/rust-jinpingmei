use crate::Event;

#[derive(Debug)]
pub struct Chapter {
    pub number: u16,
    pub title: &'static str,
    pub subtitle: &'static str,
    pub scenes: &'static [Scene],
}

impl Chapter {
    /// 十卷分卷：每十回为一卷，返回 1..=10。
    pub fn part(&self) -> u8 {
        ((self.number - 1) / 10 + 1) as u8
    }

    /// 卷内第几回（1..=10）。
    pub fn part_chapter(&self) -> u8 {
        ((self.number - 1) % 10 + 1) as u8
    }
}

#[derive(Debug)]
pub struct Scene {
    pub place: &'static str,
    pub paragraphs: &'static [&'static str],
    pub events: &'static [(Event, &'static str)],
}

/// 用地点、至少一条事件和至少一段正文写一幕，并保留指令的源码文本。
#[macro_export]
macro_rules! 幕 {
    ($place:literal, [$($event:expr),+ $(,)?], $($text:literal),+ $(,)?) => {
        $crate::book::Scene {
            place: $place,
            paragraphs: &[$($text),+],
            events: &[$(($event, stringify!($event))),+],
        }
    };
}

/// 依次给出总回次（1..=100）、回目、短题与各幕；卷次与卷内回次由总回次推出。
#[macro_export]
macro_rules! 回 {
    ($num:literal, $title:literal, $sub:literal, $($scene:expr),+ $(,)?) => {
        $crate::book::Chapter {
            number: $num,
            title: $title,
            subtitle: $sub,
            scenes: &[$($scene),+],
        }
    };
}

pub const PART_TITLES: [&str; 10] = [
    "清河结义与武家祸",
    "瓶儿密约与花园笙歌",
    "蕙莲自缢与开铺生骄",
    "帮闲趋奉与吴仙断命",
    "官商联姻与元宵烟火",
    "寿诞逢迎与官哥夭亡",
    "瓶儿香消与书童远遁",
    "雪夜荣华与贪欲丧命",
    "树倒猢狲与金莲归土",
    "众芳流散与普静度孝",
];

pub const ROMAN: [&str; 10] = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

pub mod j01;
pub mod j02;
pub mod j03;
pub mod j04;
pub mod j05;
pub mod j06;
pub mod j07;
pub mod j08;
pub mod j09;
pub mod j10;

/// 十卷，每卷十回；页面上 I–X 按钮与十卷一一对应。
pub static BOOK: &[&[Chapter]] = &[
    j01::CHAPTERS,
    j02::CHAPTERS,
    j03::CHAPTERS,
    j04::CHAPTERS,
    j05::CHAPTERS,
    j06::CHAPTERS,
    j07::CHAPTERS,
    j08::CHAPTERS,
    j09::CHAPTERS,
    j10::CHAPTERS,
];

pub fn all_chapters() -> Vec<&'static Chapter> {
    BOOK.iter().flat_map(|v| v.iter()).collect()
}
