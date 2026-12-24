# Demo sign-in

**Dormant.** The dashboard opens without signing in and does not link to this page.

Open `login.html` using the dashboard's static server.

The form is one line with two stations, username and password, that runs down into
the button. The username is pre-filled as `jiggy.bola`. Continue swaps it in place
for **Jiggy Bola**, **Presidency**, and unlocks the password. Any non-empty sample
password opens the dashboard. The edit icon returns to the username and clears the
password.

The page uses the dashboard's CSS variables and saved theme. Only the dummy
profile is stored in session storage; passwords are never stored. This static
flow does not provide real authentication.
