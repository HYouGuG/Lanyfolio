use serde_json::Value;
use std::{fs, path::Path, sync::LazyLock};

const ENGLISH_JSON: &str = include_str!("../ui/en.json");
static ENGLISH: LazyLock<Value> =
    LazyLock::new(|| serde_json::from_str(ENGLISH_JSON).expect("invalid ui/en.json"));

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Language {
    Chinese,
    English,
}

impl Default for Language {
    fn default() -> Self {
        // The UI language can differ from Windows regional formatting.
        Self::from_windows_id(unsafe { windows_sys::Win32::Globalization::GetUserDefaultUILanguage() })
    }
}

impl Language {
    pub(crate) fn from_windows_id(id: u16) -> Self {
        // All Chinese variants share primary language 0x04.
        match id & 0x03ff {
            0x04 => Self::Chinese,
            _ => Self::English,
        }
    }

    pub fn read(home: &Path) -> Self {
        fs::read(home.join("appearance.json"))
            .ok()
            .and_then(|bytes| serde_json::from_slice::<Value>(&bytes).ok())
            .and_then(|prefs| Self::parse(&prefs["language"]))
            .unwrap_or_default()
    }

    pub fn parse(value: &Value) -> Option<Self> {
        match value.as_str()? {
            "zh-CN" => Some(Self::Chinese),
            "en" => Some(Self::English),
            _ => None,
        }
    }

    pub fn code(self) -> &'static str {
        match self {
            Self::Chinese => "zh-CN",
            Self::English => "en",
        }
    }

    // Look up application messages only. Never translate library fields or paths.
    pub fn tr(self, source: &str) -> &str {
        match self {
            Self::Chinese => source,
            Self::English => ENGLISH[source].as_str().unwrap_or(source),
        }
    }

    pub fn title(self) -> &'static str {
        self.tr("览页 Lanyfolio  ·  本地书签管理器")
    }

    pub fn message(self, error: &str) -> String {
        let prefix = "常用分组读取失败，原文件已保留。";
        match error.strip_prefix(prefix) {
            Some(detail) => format!("{}{}", self.tr(prefix), self.tr(detail)),
            None => self.tr(error).to_owned(),
        }
    }

    pub fn warning(self, message: &str) -> String {
        let order = "分类顺序文件无法读取，已使用默认顺序。";
        match message.strip_suffix(order) {
            Some(first) if !first.is_empty() && self == Self::English => {
                format!("{} {}", self.tr(first), self.tr(order))
            }
            _ => self.tr(message).to_owned(),
        }
    }
}
