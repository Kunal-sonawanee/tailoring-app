import { useEffect, useState } from "react";
import { useLocation } from "react-router";
import { CheckCircle2 } from "lucide-react";

/** Shows `navigate(path, { state: { toast } })` messages for a few seconds. */
export function Toast() {
  const location = useLocation();
  const text = (location.state as { toast?: string } | null)?.toast;
  const [shown, setShown] = useState<string | undefined>(text);

  useEffect(() => {
    setShown(text);
    if (!text) return;
    const id = setTimeout(() => setShown(undefined), 2500);
    return () => clearTimeout(id);
  }, [text, location.key]);

  if (!shown) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-50 flex justify-center px-4" role="status">
      <div className="flex items-center gap-2 rounded-full bg-ok px-5 py-3 font-semibold text-white shadow-lg">
        <CheckCircle2 className="size-6" aria-hidden />
        <span>{shown}</span>
      </div>
    </div>
  );
}
