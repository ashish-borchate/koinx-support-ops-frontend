import { Link } from "react-router-dom";
import { Blocks, FileUp, LineChart, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/lib/auth";

export function TrainingAdminMenu() {
  const { can, readOnly } = useAuth();
  if (readOnly) return null;
  const manage = can("training.manage");
  const edit = can("training.edit");
  if (!manage && !edit) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="h-9 w-9 px-0" aria-label="Training settings">
          <Settings className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        {manage ? (
          <>
            <DropdownMenuItem asChild>
              <Link to="/training/sandbox" className="flex items-center gap-2">
                <Blocks className="size-4" />
                Block sandbox
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/training/import" className="flex items-center gap-2">
                <FileUp className="size-4" />
                Import package
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/training/reports" className="flex items-center gap-2">
                <LineChart className="size-4" />
                Reports & grading
              </Link>
            </DropdownMenuItem>
          </>
        ) : null}
        {edit && !manage ? (
          <DropdownMenuItem asChild>
            <Link to="/training/manage">Manage courses</Link>
          </DropdownMenuItem>
        ) : null}
        {manage && edit ? <DropdownMenuSeparator /> : null}
        {edit ? (
          <DropdownMenuItem asChild>
            <Link to="/training/manage">Manage courses</Link>
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}