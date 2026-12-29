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

## Game data (Stage 4)
1. In Supabase open SQL Editor > New query.
2. Paste all of supabase/migrations/001_game_state.sql and press Run (once only).
3. Upload the new code, keeping your filled-in js/config.js.

Check: place, move, rotate and remove a building, refreshing after each. Log in as a second
player and confirm the land is empty. Turn off the internet, place a building, and confirm
it says it was not saved. Buildings saved only in the browser before Stage 4 are not imported.

## Game clock (Stage 5)
Run supabase/migrations/002_game_clock.sql once in the SQL Editor, then upload the new code.

Make yourself the developer (your own login email), then refresh and open Settings:

    insert into public.app_developers
    select id from auth.users where email = 'you@example.com';

Remove the testing tools before release:

    drop function public.dev_advance_clock(int);
    drop function public.is_developer();
    drop table public.app_developers;

### How it works
Heartbeat every 10 seconds; a session expires after 30 seconds of silence.
On each heartbeat the database adds (server now - last heartbeat) seconds as game minutes.
Example: 25 real seconds confirmed = 25 game minutes.
An expired gap adds nothing. A new tab replaces the old session, so time is never counted twice.
A crash or refresh loses at most the few seconds since the last heartbeat.

## Resources (Stage 6)
Run supabase/migrations/003_resources.sql once, then upload the new code.
To rebalance the game, edit the production_levels table in Supabase.
Resources update with each heartbeat, so allow up to 10 seconds.

### Testing (developer account, Settings > Developer: skip time)
1. Place a Gold Mine and select it: Ready is 0.
2. Skip +1 hour: Ready is 20. Collect: gold rises by 20 and Ready returns to 0.
3. Skip +1 day: Ready stops at 100 (full).
4. Upgrade: wood and stone fall by the cost and the level becomes 2.
5. Collect in two tabs: the same resources are only added once.
6. Note Ready, log out for 2 minutes and log in: offline time adds nothing.

## Collect all (run supabase/migrations/004_collect_all.sql once)
Bubbles appear when a producer is a quarter full. Test: skip +1 hour (20% to 24% full, no bubble yet),
skip +1 hour again (bubble appears), then tap Collect all. Upgrade a building to see its new look.

## Levels, HP and timers (run supabase/migrations/005_levels_hp_timers.sql once)
Upgrade times: 1, 3, 7 and 15 minutes of active play. Production pauses while upgrading.
Balance is in the building_levels and production_levels tables.
Test: upgrade, watch the bar, or use +1 hour in developer tools to finish early.

## Limits, cancel and walls (run supabase/migrations/006_limits_cancel_walls.sql once)
Limit per type by Town Hall level: 1: 2, 2-3: 3, 4-5: 4, 6: 5. One Town Hall.
Walls: 20, 40, 60, 80. Cancelling an upgrade returns 80%.

## Storage limit (run supabase/migrations/007_storage_cap.sql once)
Each resource holds 1000, 1500, 2000, 3000, 4000 or 5000 at Town Hall levels 1 to 6.
Test: skip time and collect until a total reaches the limit.

## Construction (run supabase/migrations/008_construction.sql once)
Test: note your totals, start a Farm (50 wood, 30 s), check the scaffolding and bar, refresh
(time remaining is kept), log out for a minute and back in (no progress while away).
The "Start construction" button is the temporary confirmation until maths questions are added.

## Bulk tools (run supabase/migrations/009_bulk.sql once)
Walls: Build > Wall, tap each spot, then Build. Move Buildings: drag each building to its new spot, then Confirm.

## Town Hall caps (run supabase/migrations/010_hall_caps.sql once)
Town Hall 1-6 allows buildings up to level 2,3,3,4,5,6 and walls up to 2,3,4,5,6,7.

## Maths engine (Stage 8, no SQL)
Test page: open maths-test.html through your server or GitHub Pages.
Automated tests (needs Node 20+): run `npm test` in the project folder.
Difficulty: js/maths/questions.js. Rewards: js/maths/rewards.js.

## Creatures (Stage 9, run supabase/migrations/011_creatures.sql once)
Balance: creature_types table. Rewards: reward_tiers table. Training runs on the game clock.
Test: recruit, answer wrongly, refresh (attempts stay used), answer correctly, skip time.

## Time potion (run supabase/migrations/012_time_potion.sql once)
Questions: activities table. Correct answers add potion minutes (reward_tiers), usable on any timer.

## Stage 9 update (run supabase/migrations/013_potion_caps_odds.sql once)
Creature caps at Town Hall 1-6: 2,3,3,4,5,5. Question odds: question_odds table.

## Creature limit (run supabase/migrations/014_creature_limit.sql once)
5 creatures per Town Hall level.

## Missions (Stage 10, run supabase/migrations/015_missions.sql once)
Test:
1. Recruit creatures and let them finish training. Missions > tick them > Send team.
2. Answer the mission question; refresh and check attempts stay used.
3. Developer: skip time, then Collect. With full storage the loot waits.
4. Check the sent creature cannot join another mission or be upgraded.
5. Attack tab: tick creatures, Attack, deploy them. Collect loot. Attack again is blocked for 5 game hours.
6. Refresh during a battle: it shows as lost.
The fight runs in the browser, so a skilled student could fake the percentage destroyed.

## Enemy HP (run supabase/migrations/016_enemy_hp.sql once)
Check: start an attack. An enemy Town Hall has the same HP as yours at that level (see Building guide).

## Balance update (run supabase/migrations/017_balance.sql once)
Lower creature defence, more food to train, and expeditions now need food.

## Creature stats (run supabase/migrations/018_creature_stats.sql, after 017)
Card HP is now the battle health.

## Tower damage (run supabase/migrations/019_tower_damage.sql)
+50% for your towers and enemy towers.

## Enemy attacks (run supabase/migrations/020_enemy_attacks.sql once)
Tune in the attack_settings table. Attacks need a Town Hall.
Developer test (Settings): Send warning, answer, then Arrive now. Refresh during the battle: it counts as a defeat.

## Live defence (run supabase/migrations/021_live_defence.sql once)
The battle runs in the browser like mission attacks; the database checks timing, session and pays once.

## Spy delays (run supabase/migrations/022_delay_hours.sql)
5, 3 or 1 game hours (5, 3 or 1 real minutes).

## Ambush rules (run supabase/migrations/023_ambush_rules.sql once)
Answering is compulsory. Ambush removes 1/5 (min 3), 1/8 (min 2) or 1/10 (min 1).
Forest questions are compulsory too. A successful defence pays one random resource (not the same twice in a row).

## Journeys and bases (run supabase/migrations/024_journeys_and_bases.sql once)
Enemy journeys 1 h to 15 h 59 min, strength equal to defence, varied enemy bases.

## Run supabase/migrations/025_dismiss_and_strength.sql once
Enemy strength 115% of defence. Creatures can be sent away.

## Stage 12: Arcane Sanctum (run supabase/migrations/026_arcane_sanctum.sql once)
Test: Town Hall 4, build the Sanctum, skip time with developer tools to brew, then attack or "Arrive now".
Brewing times and boosts are in the sanctum_levels table.

## Sanctum costs (run supabase/migrations/027_sanctum_costs.sql)

## Spell costs (run supabase/migrations/028_spell_costs.sql once)

## Run supabase/migrations/029_bases_and_expeditions.sql once

## Enemy strength (run supabase/migrations/030_enemy_strength.sql)
