import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface ModulePlaceholderProps {
  title: string;
  description: string;
  plannedScope: string[];
}

export function ModulePlaceholder({
  title,
  description,
  plannedScope,
}: ModulePlaceholderProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-ink">
            {title}
          </h1>
          <p className="mt-0.5 text-sm text-ink-secondary">{description}</p>
        </div>
        <Badge variant="neutral">Phase 1 Shell · Not Yet Active</Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Planned Module Scope</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2 text-sm text-ink-secondary">
            {plannedScope.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-forest" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
