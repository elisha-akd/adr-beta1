# Demo sign-in

Open `login.html` using the dashboard's static server.

The username is pre-filled as `jiggy.bola`. Continue reveals **Jiggy Bola**,
**Presidency**, and an empty, masked password field. Any non-empty sample password
opens the dashboard. The edit icon returns to the username field and clears the
password.

The page uses the dashboard's CSS variables and saved theme. Only the dummy
profile is stored in session storage; passwords are never stored. This static
flow does not provide real authentication.
