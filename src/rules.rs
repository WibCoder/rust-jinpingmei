//! 清河世态的类型与规则。人物、身份、铺面、靠山、官阶各有专属类型，不能混填。
use std::fmt;

macro_rules! names {
    (pub enum $name:ident { $($v:ident),+ $(,)? }) => {
        #[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
        pub enum $name { $($v),+ }

        impl $name {
            pub const ALL: &'static [Self] = &[$(Self::$v),+];

            pub fn as_str(self) -> &'static str {
                match self { $(Self::$v => stringify!($v)),+ }
            }
        }

        impl std::str::FromStr for $name {
            type Err = ();
            fn from_str(name: &str) -> Result<Self, Self::Err> {
                match name.trim() {
                    $(stringify!($v) => Ok(Self::$v),)+
                    _ => Err(()),
                }
            }
        }

        impl fmt::Display for $name {
            fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
                f.write_str(self.as_str())
            }
        }
    };
}

names! { pub enum Person {
    西门庆, 吴月娘, 李娇儿, 孟玉楼, 孙雪娥, 潘金莲, 李瓶儿, 庞春梅, 西门大姐, 陈敬济,
    宋蕙莲, 如意儿, 迎春, 绣春, 小玉, 秋菊, 玳安, 平安, 琴童, 书童, 画童,
    来旺, 来保, 韩道国, 王六儿, 韩爱姐, 韩二, 蒋竹山, 武大, 武松, 郓哥, 王婆, 薛媒婆, 冯妈妈, 吴大舅, 吴二舅,
    应伯爵, 谢希大, 花子虚, 吴典恩, 常峙节, 白赉光, 祝实念, 孙寡嘴, 张二官, 云理守,
    陈洪, 夏提刑, 蔡状元, 周守备, 李衙内, 何官人, 苗青, 王三官, 林太太, 郑爱月, 李桂姐, 吴银姐, 张胜, 刘二, 李安,
    薛姑子, 王姑子, 潘道士, 黄真人, 吴神仙, 胡僧, 普静, 刘理星, 任医官, 官哥儿, 孝哥儿
} }

names! { pub enum Status {
    未现, 未婚, 待嫁, 孀居, 正室, 侧室, 外宅, 奴婢, 仆役, 小厮, 平民, 商贾, 伙计, 帮闲, 泼皮,
    官身, 吏员, 医者, 优娼, 媒妁, 术士, 僧道, 幼童, 在狱, 流配, 亡命, 出家,
    病故, 夭亡, 毒死, 自缢, 暴亡, 刑死, 战死
} }

impl Status {
    /// 是否为不可复还的死亡状态。
    pub fn is_death(self) -> bool {
        matches!(
            self,
            Self::病故 | Self::夭亡 | Self::毒死 | Self::自缢 | Self::暴亡 | Self::刑死 | Self::战死
        )
    }

    /// 人物能否从当前身份或处境转为下一种；死亡不可复还，未出场不能直入死籍。
    pub fn permits(self, who: Person, next: Self) -> bool {
        use Person::*;
        use Status::*;
        if self == next || self.is_death() {
            return false;
        }
        if next.is_death() {
            return self != 未现;
        }
        if who == 吴月娘
            && matches!(next, 奴婢 | 仆役 | 小厮 | 优娼 | 外宅 | 侧室)
        {
            return false;
        }
        if matches!(self, 正室 | 侧室) && matches!(next, 奴婢 | 仆役 | 小厮) {
            return false;
        }
        true
    }
}

names! { pub enum Shop {
    生药铺, 缎子铺, 绒线铺, 当铺, 印子铺, 绸布铺
} }

names! { pub enum Patron {
    杨提督, 李邦彦, 蔡京, 翟谦, 宋御史
} }

names! { pub enum Rank {
    副千户, 正千户
} }

impl Rank {
    pub fn level(self) -> u8 {
        match self {
            Self::副千户 => 1,
            Self::正千户 => 2,
        }
    }

    pub fn successor(self) -> Option<Self> {
        match self {
            Self::副千户 => Some(Self::正千户),
            Self::正千户 => None,
        }
    }
}

/// 「金·瓶·梅」三字各指一人：金为潘金莲，瓶为李瓶儿，梅为庞春梅。
pub const JPM_PERSONS: [Person; 3] = [Person::潘金莲, Person::李瓶儿, Person::庞春梅];

/// 这些变体就是全书使用的强校验指令。叙事写人物与风物，因果交给状态机。
///
/// 铺面不能填进人物参数，以下表达式无法通过类型检查。
/// ```compile_fail,E0308
/// use jpm::{Shop::当铺, Status, Person::西门庆, Event::转身};
/// let _ = 转身(当铺, Status::平民, Status::商贾);
/// ```
///
/// 靠山不能当作官阶授予。
/// ```compile_fail,E0308
/// use jpm::{Patron::蔡京, Event::授官};
/// let _ = 授官(蔡京);
/// ```
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Event {
    转身(Person, Status, Status),
    入门(Person, u8),
    出门(Person, &'static str),
    掌家(Person),
    宠爱(Person, i8),
    定签(Person, &'static str),
    进银(&'static str, i64),
    使银(&'static str, i64),
    开铺(Shop, &'static str, i64),
    闭铺(Shop, i64),
    靠山(Patron),
    失靠山(Patron),
    授官(Rank),
    罢官,
    害命(Person, Person, Status),
    自裁(Person, Status),
    超度(&'static str, u32),
    索命(Person, Person, Status),
    托梦(Person, &'static str),
    起因(&'static str),
    了结(&'static str, &'static str),
}

impl Event {
    pub fn op_name(&self) -> &'static str {
        match self {
            Self::转身(..) => "转身",
            Self::入门(..) => "入门",
            Self::出门(..) => "出门",
            Self::掌家(..) => "掌家",
            Self::宠爱(..) => "宠爱",
            Self::定签(..) => "定签",
            Self::进银(..) => "进银",
            Self::使银(..) => "使银",
            Self::开铺(..) => "开铺",
            Self::闭铺(..) => "闭铺",
            Self::靠山(..) => "靠山",
            Self::失靠山(..) => "失靠山",
            Self::授官(..) => "授官",
            Self::罢官 => "罢官",
            Self::害命(..) => "害命",
            Self::自裁(..) => "自裁",
            Self::超度(..) => "超度",
            Self::索命(..) => "索命",
            Self::托梦(..) => "托梦",
            Self::起因(..) => "起因",
            Self::了结(..) => "了结",
        }
    }
}

#[derive(Debug, Clone, Copy)]
pub struct OpMeta {
    pub name: &'static str,
    pub variant: &'static str,
    pub group: &'static str,
    pub summary: &'static str,
    pub arg_kinds: &'static [&'static str],
}

/// 参数种类供网页自定义试演构建器渲染下拉框或输入框：person/status/shop/patron/rank/str/int/slot/delta/money。
pub const OPS_META: &[OpMeta] = &[
    OpMeta { name: "转身", variant: "转身(Person, Status, Status)", group: "身份流转", summary: "按「旧状态 → 新状态」迁移人物处境；旧状态须与当前完全一致，死亡不可复还。孝哥儿转入「出家」同时记孝哥出家。", arg_kinds: &["person", "status", "status"] },
    OpMeta { name: "入门", variant: "入门(Person, u8)", group: "内宅名分", summary: "娶入西门内宅第 1–6 房（1 为正室、其余为侧室），同步写入六房册并设对应身份；要求未在册、该房槽位无人且本人已出场在世。", arg_kinds: &["person", "slot"] },
    OpMeta { name: "出门", variant: "出门(Person, &str)", group: "内宅名分", summary: "移出六房册并清除宠爱记录（用于发卖、逐出、改嫁出门等）；要求本人当前在六房册内。人物身份状态另用「转身」明示。", arg_kinds: &["person", "str"] },
    OpMeta { name: "掌家", variant: "掌家(Person)", group: "内宅名分", summary: "交接内宅掌事权；要求该人已出场在世且当前在六房册内。", arg_kinds: &["person"] },
    OpMeta { name: "宠爱", variant: "宠爱(Person, i8)", group: "内宅名分", summary: "增减某人的宠爱值（非零整数），结果自动夹在 0..=100 内；要求本人已出场在世。", arg_kinds: &["person", "delta"] },
    OpMeta { name: "定签", variant: "定签(Person, &str)", group: "金瓶梅命数", summary: "改写「金·瓶·梅」命数签之一格；仅限潘金莲、李瓶儿、庞春梅三人，可随情节推进多次改写。", arg_kinds: &["jpm", "str"] },
    OpMeta { name: "进银", variant: "进银(&str, i64)", group: "银钱铺面", summary: "一笔进项入柜（事由与正数银两），增加柜上现银。", arg_kinds: &["str", "money"] },
    OpMeta { name: "使银", variant: "使银(&str, i64)", group: "银钱铺面", summary: "支用柜上银两；银两须为正且不得超过当前柜上现银，否则当场拒绝、分文不扣。", arg_kinds: &["str", "money"] },
    OpMeta { name: "开铺", variant: "开铺(Shop, &str, i64)", group: "银钱铺面", summary: "出资开一处铺面并指定掌柜；要求该铺未在营、本金为正且现银充足，开成后扣本金并登记铺面。", arg_kinds: &["shop", "str", "money"] },
    OpMeta { name: "闭铺", variant: "闭铺(Shop, i64)", group: "银钱铺面", summary: "关闭或折卖一处铺面并收回余资；要求该铺当前在营，回款为正并计入现银。", arg_kinds: &["shop", "money"] },
    OpMeta { name: "靠山", variant: "靠山(Patron)", group: "官场靠山", summary: "结交一位朝中靠山（可并存多位）；西门庆须在世，且此人尚不在靠山簿中（不可重复巴结）。", arg_kinds: &["patron"] },
    OpMeta { name: "失靠山", variant: "失靠山(Patron)", group: "官场靠山", summary: "失去一位靠山（倒台、疏远或病故）；要求此人当前确在靠山簿中。", arg_kinds: &["patron"] },
    OpMeta { name: "授官", variant: "授官(Rank)", group: "官场靠山", summary: "授官或升阶：须西门庆在世、至少有一座靠山，且官阶只能从无到副千户、再升正千户。", arg_kinds: &["rank"] },
    OpMeta { name: "罢官", variant: "罢官", group: "官场靠山", summary: "革去西门庆现有官阶；要求当前确有官阶在身。", arg_kinds: &[] },
    OpMeta { name: "害命", variant: "害命(Person, Person, Status)", group: "命案与因果", summary: "行凶致死（凶手、死者、非自缢死法）：双方须已出场且在世、不可自杀；死者转入指定死法并除名六房，记入冤魂索命簿且孽业加 3。", arg_kinds: &["person", "person", "death"] },
    OpMeta { name: "自裁", variant: "自裁(Person, Status)", group: "命案与因果", summary: "自尽身亡（死法限「自缢」或「暴亡」）：本人须已出场在世；除名六房并登记死籍。", arg_kinds: &["person", "selfdeath"] },
    OpMeta { name: "超度", variant: "超度(&str, u32)", group: "命案与因果", summary: "设斋打醮荐亡消业：写明法事与消业数，消业数须为正且不超过当前孽业值（孽业不足则超度无的放矢）。", arg_kinds: &["str", "uint"] },
    OpMeta { name: "索命", variant: "索命(Person, Person, Status)", group: "命案与因果", summary: "冤魂索仇人性命：亡魂须已死，仇人须在世且确在该亡魂的索命簿上；仇人转入指定死法（暴亡/病故/毒死）并从簿中勾销，孽业减 2（最低到 0）。", arg_kinds: &["person", "person", "ghostdeath"] },
    OpMeta { name: "托梦", variant: "托梦(Person, &str)", group: "幽梦与因果", summary: "亡魂入梦示兆：托梦者必须已经死亡，梦境题签不可重复入册。", arg_kinds: &["person", "str"] },
    OpMeta { name: "起因", variant: "起因(&str)", group: "伏笔开合", summary: "埋下一桩未了伏笔；同名未了伏笔不可重复埋设。", arg_kinds: &["thread"] },
    OpMeta { name: "了结", variant: "了结(&str, &str)", group: "伏笔开合", summary: "了结一桩伏笔并写明结果；必须已有同名未了伏笔，否则当场拒绝。", arg_kinds: &["thread", "str"] },
];

impl Event {
    /// 规范的 Rust 源码表达式文本，与 `stringify!` 的排版一致。
    pub fn code(&self) -> String {
        use Event::*;
        match self {
            转身(w, o, n) => format!("转身({w}, {o}, {n})"),
            入门(w, s) => format!("入门({w}, {s})"),
            出门(w, r) => format!("出门({w}, {})", crate::json_str(r)),
            掌家(w) => format!("掌家({w})"),
            宠爱(w, d) => format!("宠爱({w}, {d})"),
            定签(w, l) => format!("定签({w}, {})", crate::json_str(l)),
            进银(r, a) => format!("进银({}, {a})", crate::json_str(r)),
            使银(r, a) => format!("使银({}, {a})", crate::json_str(r)),
            开铺(s, k, c) => format!("开铺({s}, {}, {c})", crate::json_str(k)),
            闭铺(s, r) => format!("闭铺({s}, {r})"),
            靠山(p) => format!("靠山({p})"),
            失靠山(p) => format!("失靠山({p})"),
            授官(r) => format!("授官({r})"),
            罢官 => "罢官".to_string(),
            害命(k, v, d) => format!("害命({k}, {v}, {d})"),
            自裁(w, d) => format!("自裁({w}, {d})"),
            超度(l, a) => format!("超度({}, {a})", crate::json_str(l)),
            索命(g, t, d) => format!("索命({g}, {t}, {d})"),
            托梦(g, l) => format!("托梦({g}, {})", crate::json_str(l)),
            起因(n) => format!("起因({})", crate::json_str(n)),
            了结(n, h) => format!("了结({}, {})", crate::json_str(n), crate::json_str(h)),
        }
    }

    /// 供浏览器 JS 引擎直接执行的参数数组（字符串已做 JSON 转义，整数原样输出）。
    pub fn args_json(&self) -> String {
        use Event::*;
        match self {
            转身(a, b, c) => format!("[{},{},{}]", crate::json_str(a.as_str()), crate::json_str(b.as_str()), crate::json_str(c.as_str())),
            入门(a, b) => format!("[{},{}]", crate::json_str(a.as_str()), b),
            出门(a, b) => format!("[{},{}]", crate::json_str(a.as_str()), crate::json_str(b)),
            掌家(a) => format!("[{}]", crate::json_str(a.as_str())),
            宠爱(a, b) => format!("[{},{}]", crate::json_str(a.as_str()), b),
            定签(a, b) => format!("[{},{}]", crate::json_str(a.as_str()), crate::json_str(b)),
            进银(a, b) | 使银(a, b) => format!("[{},{}]", crate::json_str(a), b),
            开铺(a, b, c) => format!("[{},{},{}]", crate::json_str(a.as_str()), crate::json_str(b), c),
            闭铺(a, b) => format!("[{},{}]", crate::json_str(a.as_str()), b),
            靠山(a) | 失靠山(a) => format!("[{}]", crate::json_str(a.as_str())),
            授官(a) => format!("[{}]", crate::json_str(a.as_str())),
            罢官 => "[]".to_string(),
            害命(a, b, c) | 索命(a, b, c) => format!("[{},{},{}]", crate::json_str(a.as_str()), crate::json_str(b.as_str()), crate::json_str(c.as_str())),
            自裁(a, b) => format!("[{},{}]", crate::json_str(a.as_str()), crate::json_str(b.as_str())),
            超度(a, b) => format!("[{},{}]", crate::json_str(a), b),
            托梦(a, b) => format!("[{},{}]", crate::json_str(a.as_str()), crate::json_str(b)),
            起因(a) => format!("[{}]", crate::json_str(a)),
            了结(a, b) => format!("[{},{}]", crate::json_str(a), crate::json_str(b)),
        }
    }
}
