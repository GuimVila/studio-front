// All costs are per second except for take-off. A quiet pause restores enough
// stamina to keep exploring. Meals and sleeping can still fill the whole bar.
export const REST_LIMIT = 75;
export const RUN_MINIMUM = 12;

// The HUD uses whole points. Don't consume a meal while it shows two full bars.
export function metersFull(energy: number, health: number) {
  return Math.round(energy) >= 100 && health >= 100;
}

export function stamina(
  value: number,
  dt: number,
  moving: boolean,
  running: boolean,
  chopping: boolean,
  swimming: boolean,
) {
  const drain = (moving && running ? 0.19 : 0) + (chopping ? 0.48 : 0) + (swimming ? 0.12 : 0);
  if (drain) return Math.max(0, value - drain * dt);
  if (moving || value >= REST_LIMIT) return value;
  return Math.min(REST_LIMIT, value + dt * 1.15);
}

export function makeJump() {
  let buffer = 0,
    grace = 0;
  const clear = () => {
    buffer = grace = 0;
  };
  return {
    clear,
    // Use one press once. The second impulse requires another press in mid-air.
    step(dt: number, pressed: boolean, grounded: boolean, allowed: boolean, canSpin: boolean) {
      if (!allowed) {
        clear();
        return null;
      }
      grace = grounded ? 0.14 : Math.max(0, grace - dt);
      buffer = pressed ? 0.14 : Math.max(0, buffer - dt);
      if (buffer && grace) {
        clear();
        return "launch";
      }
      if (pressed && !grounded && canSpin) {
        clear();
        return "spin";
      }
      return null;
    },
  };
}

export function takeOff(actor: { grounded: boolean; vy: number }, rampSpeed?: number) {
  actor.grounded = false;
  actor.vy = rampSpeed === undefined ? 9.2 : 11 + Math.min(5, Math.max(0, rampSpeed) * 0.5);
}

export function restoreMeter(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 100;
}

// Benefits are in game points. Cooking at a shelter is useful even with a full energy bar.
export const meals = {
  strawberry: [4, 1],
  blackberry: [5, 1],
  strawberryTree: [6, 2],
  chestnut: [6, 2],
  hazelnut: [7, 2],
  mushroom: [8, 3],
  roastedChestnuts: [16, 7],
  trout: [6, 2],
  grilledTrout: [22, 12],
} as const;
type Food = keyof typeof meals;
export function serving(food: Food, energy: number, health: number) {
  const [fuel, healing] = meals[food];
  return { energy: Math.min(fuel, 100 - energy), health: Math.min(healing, 100 - health) };
}

// Pick the best effective gain. On a tie keep the bigger portion for later.
export function chooseMeal(pantry: Partial<Record<Food, number>>, energy: number, health: number) {
  if (metersFull(energy, health)) return null;
  let selected: Food | null = null,
    best = 0,
    leastWaste = Infinity;
  for (const food of Object.keys(meals) as Food[]) {
    if (!(Number(pantry[food]) > 0)) continue;
    const gain = serving(food, energy, health);
    const score = gain.energy + gain.health;
    const waste = meals[food][0] + meals[food][1] - score;
    if (score > 0 && (score > best || (score === best && waste < leastWaste))) {
      selected = food;
      best = score;
      leastWaste = waste;
    }
  }
  return selected;
}

// A second jump redirects the boost. It never inherits a previous boost
// when the next take-off is already buffered before touching down.
export function jumpBoost(direction: number) {
  return { vx: Math.sin(direction) * 4.5, vz: Math.cos(direction) * 4.5 };
}
