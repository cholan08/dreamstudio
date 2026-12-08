import {
  Armchair,
  Bookmark,
  BrickWall,
  FolderOpen,
  Images,
  Lightbulb,
  MousePointer2,
  Palette,
  PanelTop,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import type { ToolId } from '../editorStore';

export interface ToolInfo {
  id: ToolId;
  label: string;
  icon: LucideIcon;
  /** Keyboard key that opens the tool. */
  key?: string;
  /** One line about what the tool does (tooltip and drawer heading). */
  description: string;
  group: 'design' | 'output' | 'project';
}

export const TOOLS: ToolInfo[] = [
  {
    id: 'select',
    label: 'Select',
    icon: MousePointer2,
    key: '1',
    description: 'Pick parts, whole cabinets or groups like all base units',
    group: 'design',
  },
  {
    id: 'materials',
    label: 'Materials',
    icon: Palette,
    key: '2',
    description: 'Laminates, stone, colours — click or drag onto parts',
    group: 'design',
  },
  {
    id: 'furniture',
    label: 'Furniture',
    icon: Armchair,
    key: '3',
    description: 'Chairs, tables, plants, decor — drag into the room',
    group: 'design',
  },
  {
    id: 'ceiling',
    label: 'Ceiling',
    icon: PanelTop,
    key: '4',
    description: 'False ceilings: flat, border with cove light, tray, slats',
    group: 'design',
  },
  {
    id: 'windows',
    label: 'Walls',
    icon: BrickWall,
    key: '5',
    description: 'Windows, glass doors, wall panels and the view outside',
    group: 'design',
  },
  {
    id: 'lighting',
    label: 'Lighting',
    icon: Lightbulb,
    key: '6',
    description: 'Moods, switches, light fixtures, cabinet LEDs, sun',
    group: 'design',
  },
  {
    id: 'assistant',
    label: 'Assistant',
    icon: Sparkles,
    key: '8',
    description: 'Type what to change — the AI does it, one Undo takes it back',
    group: 'design',
  },
  {
    id: 'views',
    label: 'Views',
    icon: Bookmark,
    key: '7',
    description: 'Saved camera positions for images, videos and presenting',
    group: 'output',
  },
  {
    id: 'media',
    label: 'Media',
    icon: Images,
    description: 'Photoreal images and videos of this project',
    group: 'output',
  },
  {
    id: 'project',
    label: 'Project',
    icon: FolderOpen,
    description: 'Import designs, versions, import report',
    group: 'project',
  },
];

export const toolInfo = (id: ToolId): ToolInfo => TOOLS.find((tool) => tool.id === id) ?? TOOLS[0]!;
