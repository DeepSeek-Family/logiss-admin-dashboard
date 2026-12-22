import { Badge } from "./Badge";
import { tripStatusStyle } from "./tripStatusConfig";

export const TripStatusBadge = ({
  status,
  className = "",
}: {
  status: string;
  className?: string;
}) => {
  const { variant, label, dot } = tripStatusStyle(status);
  return (
    <Badge variant={variant} dot={dot} className={className}>
      {label}
    </Badge>
  );
};
