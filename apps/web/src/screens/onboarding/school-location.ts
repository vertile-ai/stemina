// Resolve the state on the device. The school search never needs the learner's coordinates.
export async function schoolSearchState({ latitude, longitude }: GeolocationCoordinates) {
  const response = await fetch('/school-states.json');
  if (!response.ok) return;
  const { states }: { states: Record<string, number[][][]> } = await response.json();
  // Count crossings of a ray to the east. Odd parity includes islands and excludes holes such as the ACT in NSW.
  for (const [state, rings] of Object.entries(states)) {
    let inside = false;
    for (const ring of rings) {
      for (let i = 1; i < ring.length; i++) {
        const [x1, y1] = ring[i - 1];
        const [x2, y2] = ring[i];
        if ((y1 > latitude) !== (y2 > latitude) && longitude < x1 + (latitude - y1) * (x2 - x1) / (y2 - y1)) {
          inside = !inside;
        }
      }
    }
    if (inside) return state;
  }
}
