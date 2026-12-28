type Position = { x: number; z: number };

// The valley's height field is static. Retain one exact sample per animal,
// separate from its rendered position (which can include a jump or bob).
export function animalGround(
  heightAt: (x: number, z: number) => number,
  waterSurfaceAt: (x: number, z: number) => number | null,
  world: { W: number; D: number },
) {
  const feet = new WeakMap<Position, Position & { y: number }>();

  function remember(animal: Position, y: number) {
    const point = feet.get(animal);
    if (point) {
      point.x = animal.x;
      point.z = animal.z;
      point.y = y;
    } else {
      feet.set(animal, { x: animal.x, z: animal.z, y });
    }
    return y;
  }

  function height(animal: Position) {
    const point = feet.get(animal);
    if (point && animal.x === point.x && animal.z === point.z) return point.y;
    return remember(animal, heightAt(animal.x, animal.z));
  }

  function step(animal: Position, x: number, z: number, aquatic: boolean) {
    if (Math.abs(x) >= world.W / 2 - 10 || Math.abs(z) >= world.D / 2 - 10) return false;
    const y = heightAt(x, z);
    if (!(y < 90)) return false;
    if (aquatic) {
      // A torrent changes depth across the two-metre ground triangles.
      // Test the actual submerged bed, including after a change of heading.
      const surface=waterSurfaceAt(x,z);
      if (surface === null || surface-y<.055) return false;
    } else {
      // Allow wading and walking out of deep water, never into deeper water.
      const surface = waterSurfaceAt(x, z);
      if (surface !== null && surface - y > .3) {
        const previous = waterSurfaceAt(animal.x, animal.z);
        if (previous === null || surface - y >= previous - height(animal)) return false;
      }
    }
    animal.x = x;
    animal.z = z;
    remember(animal, y);
    return true;
  }

  return { height, step };
}
