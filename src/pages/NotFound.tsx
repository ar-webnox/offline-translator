import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import { EmptyState } from "@/components/ui/primitives";
import { Button } from "@/components/ui/Button";

export default function NotFound() {
  return <EmptyState icon={<Compass size={22} />} title="Page not found" action={<Link to="/"><Button variant="primary">Go to Home</Button></Link>}>That address doesn’t exist in this app.</EmptyState>;
}
