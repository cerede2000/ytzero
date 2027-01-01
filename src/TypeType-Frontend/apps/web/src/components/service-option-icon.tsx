import { Puzzle } from "lucide-react";
import type { ServiceOption } from "../lib/service-options";
import { ServiceIcon } from "./service-icon";

export function ServiceOptionIcon({
  option,
}: {
  option: Pick<ServiceOption, "path" | "image" | "color" | "label">;
}) {
  if (option.image)
    return (
      <img
        src={option.image}
        alt={option.label}
        width={16}
        height={16}
        className="size-4 object-contain"
      />
    );
  if (option.path)
    return <ServiceIcon path={option.path} color={option.color} label={option.label} />;
  return <Puzzle size={16} color={option.color} role="img" aria-label={option.label} />;
}
