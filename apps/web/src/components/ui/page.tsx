import { cn } from "@/lib/utils";

export function Page({ className, wide, ...props }: React.ComponentProps<"div"> & { wide?: boolean }) {
  return <div className={cn("mx-auto w-full px-4 py-8 sm:px-6 lg:px-8", wide ? "max-w-[1680px]" : "max-w-[1440px]", "animate-in fade-in-0 slide-in-from-bottom-2 duration-300", className)} {...props} />;
}
