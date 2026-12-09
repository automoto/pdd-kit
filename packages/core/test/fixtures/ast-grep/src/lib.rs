fn login() {
}

fn helper_count() {
}

pub fn login(user: &str) -> bool {
    user == "admin"
}

fn helper_count(items: &[i32]) -> usize {
    items.len()
}

impl Account {
    pub fn new(name: String) -> Self {
        Self { name }
    }
}

pub struct Account {
    name: String,
}
