use laravel::time::{Timestamp, civil};

pub fn trim_opt(value: Option<String>) -> Option<String> {
    value.map(|v| v.trim().to_string()).filter(|v| !v.is_empty())
}

pub fn env_non_empty(key: &str) -> Option<String> {
    trim_opt(std::env::var(key).ok())
}

pub fn capitalize_words(input: &str) -> String {
    let mut result = String::with_capacity(input.len());
    let mut capitalize_next = true;

    for ch in input.trim().chars() {
        if capitalize_next && ch.is_alphabetic() {
            for upper in ch.to_uppercase() {
                result.push(upper);
            }
            capitalize_next = false;
        } else {
            result.push(ch);
            capitalize_next = ch.is_whitespace() || matches!(ch, '(' | '/' | '-');
        }
    }

    result
}

pub fn clean_capitalized_opt(value: Option<String>) -> Option<String> {
    value.map(|v| capitalize_words(&v)).filter(|v| !v.is_empty())
}

pub fn parse_wib_date_start(raw: Option<&str>) -> Option<Timestamp> {
    let text = raw.map(str::trim).filter(|s| !s.is_empty())?;
    let date: civil::Date = text.parse().ok()?;
    date.at(0, 0, 0, 0).in_tz("Asia/Jakarta").ok().map(|z| z.timestamp())
}

pub fn parse_wib_date_end(raw: Option<&str>) -> Option<Timestamp> {
    let text = raw.map(str::trim).filter(|s| !s.is_empty())?;
    let date: civil::Date = text.parse().ok()?;
    date.at(23, 59, 59, 999_999_999)
        .in_tz("Asia/Jakarta")
        .ok()
        .map(|z| z.timestamp())
}
