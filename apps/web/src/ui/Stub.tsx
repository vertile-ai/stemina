// Placeholder for a screen whose workstream has not landed. Shows which board it implements.
import { Card, CardTitle, Icon } from '@app/ui/web';

export function ScreenStub({ title, board, workstream }: { title: string; board: string; workstream: string }) {
  return (
    <>
      <h1 className="text-20 font-bold sm:text-28">{title}</h1>
      <Card className="flex items-center gap-4">
        <Icon name="construction" className="text-24 text-muted" />
        <div className="flex flex-col gap-1">
          <CardTitle>Being built</CardTitle>
          <p className="text-14 text-ink-2">
            Workstream {workstream} implements design/play/boards/{board}.dc.html here (docs/build-plan.md).
          </p>
        </div>
      </Card>
    </>
  );
}
