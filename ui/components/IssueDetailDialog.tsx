import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { VisuallyHidden } from "radix-ui";
import TopicView from "./TopicView";

interface Props {
  issueId: number | null;
  onClose: () => void;
  onRefresh: () => void;
}

export default function IssueDetailDialog({ issueId, onClose, onRefresh }: Props) {
  return (
    <Dialog open={issueId !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="sm:max-w-2xl h-[80vh] p-0 flex flex-col overflow-hidden">
        <VisuallyHidden.Root>
          <DialogTitle>Issue Detail</DialogTitle>
        </VisuallyHidden.Root>
        {issueId !== null && (
          <TopicView issueId={issueId} onRefresh={onRefresh} />
        )}
      </DialogContent>
    </Dialog>
  );
}
