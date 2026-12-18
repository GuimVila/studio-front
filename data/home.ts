// The home's door. The owner fills in the background (a photo or a looping video).
// While it is null, the door shows the light of the hour in the studio, drawn in code.
export type DoorBackground =
  | { type: "image"; src: string; alt: string }
  | { type: "video"; src: string; poster?: string };

export const doorBackground: DoorBackground | null = null;
