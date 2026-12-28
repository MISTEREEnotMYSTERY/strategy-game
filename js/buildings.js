// Building data only: no rendering code here. w and d are footprint sizes in grid cells.
export const BUILDINGS = {
  townhall: { name: 'Town Hall', icon: '🏛️', w: 4, d: 4, desc: 'The heart of your kingdom.', production: 'Nothing yet' },
  goldmine: { name: 'Gold Mine', icon: '⛏️', w: 3, d: 3, desc: 'Miners dig for shiny gold.', production: '30 gold per hour' },
  lumber:   { name: 'Lumber Mill', icon: '🪵', w: 3, d: 2, desc: 'Turns logs into planks.', production: '25 wood per hour' },
  farm:     { name: 'Food Farm', icon: '🌾', w: 4, d: 3, desc: 'Grows crops to feed your people.', production: '40 food per hour' },
  quarry:   { name: 'Quarry', icon: '🪨', w: 3, d: 3, desc: 'Cuts stone from the rock.', production: 'Stone' },
  wall:     { name: 'Wall', icon: '🧱', w: 1, d: 1, desc: 'Blocks attackers and protects your base.', production: 'Nothing' },
  sanctum:  { name: 'Arcane Sanctum', icon: '🔮', w: 3, d: 3, desc: 'Brews spells for attack and defence.', production: 'Spells' },
  tower:    { name: 'Defence Tower', icon: '🏹', w: 2, d: 2, desc: 'Keeps watch over your land.', production: 'None (defence)' }
};
