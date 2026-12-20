use app::models::User;
use laravel::testing::prelude::*;

#[laravel::test]
async fn guests_can_view_the_about_page(app: Application) {
    app.get("/about").await.assert_ok().assert_inertia().component("About");
}

#[laravel::test]
async fn authenticated_users_can_view_the_about_page(app: Application) -> laravel::Result<()> {
    let user = User::factory().create().await?;

    app.get("/about")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("About");

    Ok(())
}
