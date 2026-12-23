import { Baby, Bike, Book, Camera, Car, Dumbbell, Gem, Laptop, Leaf, Music, Package, Shirt, Smartphone, Sofa, Tv, Wrench, type LucideProps } from "lucide-react";
const ICONS = { smartphone: Smartphone, laptop: Laptop, tv: Tv, sofa: Sofa, car: Car, bike: Bike, shirt: Shirt, book: Book, dumbbell: Dumbbell, baby: Baby, camera: Camera, music: Music, wrench: Wrench, leaf: Leaf, gem: Gem, package: Package };
export function CategoryIcon({ name, ...props }: LucideProps & { name: string }) {
  const Icon = ICONS[name as keyof typeof ICONS] ?? Package;
  return <Icon aria-hidden {...props} />;
}
