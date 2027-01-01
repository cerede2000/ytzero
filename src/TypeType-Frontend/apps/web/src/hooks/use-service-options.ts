import { useQuery } from "@tanstack/react-query";
import { fetchServices } from "../lib/api-services";
import { toApiUrl } from "../lib/env";
import { SERVICE_OPTIONS, type ServiceOption } from "../lib/service-options";

const PLUGIN_COLOR = "#8b8b93";

// Plugin services come from the server: the built-in ones stay first, then every searchable plugin the admin
// installed and that is running.
export function useServiceOptions(): ServiceOption[] {
  const services = useQuery({
    queryKey: ["services"],
    queryFn: fetchServices,
    staleTime: 5 * 60_000,
  });
  const plugins = (services.data ?? [])
    .filter((service) => service.kind === "plugin" && service.available)
    .filter((service) => service.capabilities.includes("search"))
    .map((service) => ({
      id: service.id,
      label: service.name,
      image: service.icon ? toApiUrl(service.icon) : undefined,
      color: PLUGIN_COLOR,
    }));
  return [...SERVICE_OPTIONS, ...plugins];
}
