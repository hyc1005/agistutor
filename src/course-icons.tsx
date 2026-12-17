import Database from 'kubai-icons-react/line/icons/database';
import GitBranch from 'kubai-icons-react/line/icons/git-branch';
import Globe from 'kubai-icons-react/line/icons/globe';
import Layers from 'kubai-icons-react/line/icons/layers';
import LayoutDashboard from 'kubai-icons-react/line/icons/layout-dashboard';
import MapIcon from 'kubai-icons-react/line/icons/map';
import Mountain from 'kubai-icons-react/line/icons/mountain';
import Network from 'kubai-icons-react/line/icons/network';
import Radar from 'kubai-icons-react/line/icons/radar';
import Ruler from 'kubai-icons-react/line/icons/ruler';
import Satellite from 'kubai-icons-react/line/icons/satellite';
import Target from 'kubai-icons-react/line/icons/target';
import Terminal from 'kubai-icons-react/line/icons/terminal';
import Toolbox from 'kubai-icons-react/line/icons/toolbox';
import type { KubaiIconComponent } from 'kubai-icons-react';
import type { CourseStage } from './curriculum';

const ICON_BY_COURSE: Record<string, KubaiIconComponent> = {
  physical: Mountain,
  earth: Globe,
  survey: Ruler,
  gnss: Satellite,
  programming: Terminal,
  structures: GitBranch,
  cartography: MapIcon,
  gis: Layers,
  database: Database,
  remote: Radar,
  analysis: Target,
  development: LayoutDashboard,
  web3d: Mountain,
  software: Toolbox,
  '3s': Network,
};

export const STAGE_COLOR: Record<CourseStage, string> = {
  基础: '#1f5c45',
  核心: '#236b8e',
  拓展: '#a8552a',
  实战: '#4b5b8a',
};

const COLOR_BY_COURSE: Record<string, string> = {
  physical: STAGE_COLOR['基础'],
  earth: STAGE_COLOR['基础'],
  survey: STAGE_COLOR['基础'],
  gnss: STAGE_COLOR['基础'],
  programming: STAGE_COLOR['基础'],
  structures: STAGE_COLOR['基础'],
  cartography: STAGE_COLOR['核心'],
  gis: STAGE_COLOR['核心'],
  database: STAGE_COLOR['核心'],
  remote: STAGE_COLOR['核心'],
  analysis: STAGE_COLOR['拓展'],
  development: STAGE_COLOR['拓展'],
  web3d: STAGE_COLOR['拓展'],
  software: STAGE_COLOR['实战'],
  '3s': STAGE_COLOR['实战'],
};

export function CourseIcon({ courseId, size = 22 }: { courseId: string; size?: number }) {
  const Icon = ICON_BY_COURSE[courseId] ?? Globe;
  const color = COLOR_BY_COURSE[courseId] ?? '#1f5c45';
  return <Icon size={size} color={color} variant="outline" strokeWidth={1.6} trigger="parent" />;
}
