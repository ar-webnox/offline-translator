import { Link } from "react-router-dom";
import { Star } from "lucide-react";
import { SavedList } from "@/components/SavedList";
import { EmptyState } from "@/components/ui/primitives";

export default function Favorites() {
  return (
    <SavedList kind="favorites" title="Favorites" description="Translations you starred, kept on this device."
      empty={<EmptyState icon={<Star size={22} />} title="No favorites yet" action={<Link className="text-sm font-medium text-accent underline underline-offset-2" to="/translate">Open the translator</Link>}>Star a translation to keep it here for quick access.</EmptyState>} />
  );
}
