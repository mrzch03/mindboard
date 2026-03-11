import { useState } from "react";
import { FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

interface Props {
  onClose: () => void;
  onCreated: () => void;
}

export default function CreateProjectDialog({ onClose, onCreated }: Props) {
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleChooseDir = async () => {
    const path = await window.mindboard.dialog.openDirectory();
    if (path) setSelectedPath(path);
  };

  const handleCreate = async () => {
    if (!selectedPath) return;
    setSubmitting(true);
    try {
      await window.mindboard.projects.create(selectedPath);
      onCreated();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const workspaceName = selectedPath ? selectedPath.split("/").pop() || selectedPath : null;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New Workspace</DialogTitle>
          <DialogDescription>
            Choose a directory to use as a workspace for your agents and issues.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <Button
            type="button"
            variant="outline"
            className="w-full justify-start gap-2"
            onClick={handleChooseDir}
          >
            <FolderOpen className="size-4" />
            Choose Directory
          </Button>

          {selectedPath && (
            <div className="space-y-1">
              <p className="text-sm font-medium">{workspaceName}</p>
              <p className="text-xs text-muted-foreground font-mono break-all">{selectedPath}</p>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleCreate} disabled={submitting || !selectedPath}>
            Create
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
