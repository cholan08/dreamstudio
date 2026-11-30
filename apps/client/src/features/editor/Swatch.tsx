/** A small square showing a material: its texture image, or its colour. */
export function Swatch({
  color,
  image,
  size = 'h-8 w-8',
}: {
  color: string;
  image?: string | null;
  size?: string;
}) {
  return (
    <span
      className={`${size} block shrink-0 rounded-md border border-neutral-300`}
      style={
        image
          ? { backgroundImage: `url(${image})`, backgroundSize: 'cover', backgroundColor: color }
          : { backgroundColor: color }
      }
    />
  );
}
