use laravel::config::database::{ConnectionConfig, Database};
use laravel::config::{self, Env};
use laravel::time::ToSpan;

#[config::section]
fn database(env: &Env) -> Database {
    let mut database = Database::from_env(env);

    database
        .add_connection(
            "mariadb",
            ConnectionConfig::new("mariadb://root@127.0.0.1:3306/project_firewatch_ai")
                .max_connections(25)
                .acquire_timeout(5.seconds())
                .idle_timeout(300.seconds()),
        )
        .apply_env(env);

    database
}
