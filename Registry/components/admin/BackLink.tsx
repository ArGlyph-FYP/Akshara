"use client";

import Link, { useLinkStatus } from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * "← All datasets" style link back to a list page. The padding makes the whole pill clickable (the text alone was a
 * 20 px target), the negative margin keeps the text where it was, and the arrow turns into a spinner while the next
 * page loads, so a slow first load (dev compile, cold server) doesn't look like a missed click.
 */
export function BackLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "-mx-2 -my-1.5 inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        className,
      )}
    >
      <BackIcon />
      {children}
    </Link>
  );
}

function BackIcon() {
  const { pending } = useLinkStatus();
  return pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <ArrowLeft className="size-4" aria-hidden />;
}
