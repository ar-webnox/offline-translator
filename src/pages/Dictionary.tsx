import { Link } from "react-router-dom";
import { BookA, Search } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/ui/primitives";
import { Button } from "@/components/ui/Button";

export default function Dictionary() {
  return (
    <div>
      <PageHeader title="Dictionary" description="Look up words and meanings offline." />
      <label className="relative mb-6 block max-w-xl">
        <Search size={17} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-faint" aria-hidden /><span className="sr-only">Search the dictionary</span>
        <input disabled placeholder="Search a word" className="h-11 w-full rounded-xl border border-line bg-sunken ps-10 pe-3 text-[15px] placeholder:text-faint disabled:cursor-not-allowed" />
      </label>
      <EmptyState icon={<BookA size={22} />} title="No dictionaries installed" action={<Link to="/models"><Button>Open models</Button></Link>}>
        Dictionary packs aren’t available yet. When they are, they’ll be downloadable here and searchable without a connection.
      </EmptyState>
    </div>
  );
}
