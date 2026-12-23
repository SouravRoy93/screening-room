import { Link } from "wouter";
import { PageHead } from "@/components/page-head";

export default function NotFound() {
  return (
    <div>
      <PageHead title="Page not found" />
      <div className="empty">
        <p>There's nothing at this address.</p>
        <Link href="/" className="btn btn-primary">Go to Today</Link>
      </div>
    </div>
  );
}
