/**
 * Site photographs that were taken off the website at the client's request (see media-archive/README.md).
 *
 * The file itself is no longer in public/images, but its name stays a valid value in the CMS database (the photo
 * drop-downs are database enums, and removing a value from an enum would fail on any page that still uses it).
 * Content saved earlier that still points at one of these photographs is shown with the replacement instead, so a
 * retired photograph can never appear on the website, whatever an old page, draft or backup still says.
 *
 * CH-061 (07.12.2026): the red-carpet staircase.
 */
export const retiredImages: Readonly<Record<string, { replacement: string; alt: string }>> = {
  "hc26-stairs.jpg": { replacement: "hc26-street-view.jpg", alt: "The view from the hotel's door: a red Austro-Hungarian building and the cathedral's spire" },
};

export const isRetiredImage = (file: string | null | undefined): boolean => Boolean(file && Object.hasOwn(retiredImages, file));
