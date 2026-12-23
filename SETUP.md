# Supabase setup

## 1. Create the project
Sign up at supabase.com, choose New project, pick a name, database password and nearby region.

## 2. Configure authentication
- Authentication > Sign In / Providers: keep Email on. Set minimum password length to 8.
- For prototype testing, turn **Confirm email** off. Anyone can then register any address, so turn it back on before real use.
- Authentication > URL Configuration: set Site URL to your game's address and add these Redirect URLs:
  - http://localhost:8000/login.html
  - https://USERNAME.github.io/REPOSITORY/login.html

## 3. Add your settings
This site has no build step, so it cannot read a .env file. js/config.js does that job.
Copy the Project URL and the **publishable** key (Project Settings > API Keys) into it.
Never use a secret or service_role key.

## 4. Run
    python3 -m http.server 8000
Open http://localhost:8000/login.html

## Password reset emails
Supabase's built-in email service only sends to members of your Supabase organisation and is heavily rate limited.
Test reset with your own team email. For student addresses, set up custom SMTP (Authentication > Emails > SMTP Settings).

## Test checklist
Register, refresh (still logged in), log out, open index.html (sent to login), wrong password, reset password.

## Security note
The login gate runs in the browser; game files are still downloadable. Passwords are handled only by Supabase Auth.
When game data is added later, protect every table with Row Level Security.
