# HOI4 / EU4 Multiplayer Country Picker

An interactive web application styled after the Hearts of Iron IV in-game interface, for Paradox multiplayer groups to manage player sign-ups, determine draft order, and randomly assign countries via a "Mystery Crate" system. Supports two campaigns: **Hearts of Iron IV** and **Europa Universalis IV / V**.

## Features

- **Mission Briefing (Setup)**:
  - Campaign switcher: HOI4 or EU4/EU5 country pools (each remembers its own settings).
  - Difficulty presets per campaign — **All / Easy / Medium / Hard** chips that combine
    freely; selecting every category lights up All. Each country row shows its tier badge.
  - Add/Remove Commander (Player) names.
  - Customize the pool of "Strategic Targets" further with manual add/remove
    (custom countries survive preset changes).
  - Set the number of picks per player.

- **Determine Pick Order**:
  - Spinning wheel to determine the draft sequence — the winner is drawn with a
    cryptographically uniform random pick (`crypto.getRandomValues`), and the wheel
    animates to that result, so every spin is provably fair.
  - Spin by button or by flicking the wheel; the final remaining player is seated automatically.

- **Country Requisition (Drafting)**:
  - **Mystery Crates**: countries are shuffled onto numbered "Top Secret" dossiers
    with a crypto-seeded Fisher–Yates shuffle at draft start — each crate genuinely
    holds its own hidden country.
  - **Sequential Drafting**: picks proceed in blocks (Player A picks all of theirs, then Player B, ...).
  - **Veto System**: "Declare Invalid" burns a pick — the country is out for the rest
    of the draft and its owner immediately takes a replacement pick before normal
    order resumes. The freshest pick is armed by default, and clicking ANY revealed
    dossier selects it instead, so earlier picks can be invalidated retroactively —
    even after the final pick. The draft only ends when someone presses **Complete Draft**.
  - **Audio Effects**: sounds for wheel spins and crate reveals.

- **Peace Conference (Summary)**:
  - Final dashboard showing all assigned countries per player.
  - "Draft Again" restarts with the full configured pool (drafted and burned countries return).

## Screenshots

### 1. Setup Phase
Manage your commanders and country pool.
![Setup Phase](screenshots/ui1.png)

### 2. Pick Order Wheel
Determine who gets first pick with a provably fair wheel.
![Pick Order](screenshots/ui2.png)

### 3. Mystery Crate Drafting
Select numbered dossiers to reveal your assigned country.
![Crate Drafting](screenshots/ui3.png)

### 4. Final Assignments
Review the final roster.
![Summary](screenshots/ui4.png)

## Installation & Usage

1. Clone the repository.
2. Open `index.html` in any modern web browser.
3. No build steps or server required (Vanilla JS/HTML/CSS).
