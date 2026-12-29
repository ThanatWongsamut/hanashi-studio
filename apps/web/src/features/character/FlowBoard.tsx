import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import {
  ReactFlow,
  Handle,
  Position,
  type Node,
  type NodeProps,
  type Edge,
  type XYPosition,
  type OnNodesChange,
} from '@xyflow/react';
import { ScanFace, ImagePlus, WandSparkles, Image } from 'lucide-react';
import { Icon } from '../../components/Modal.tsx';

const labels = {
  identityNode: { title: 'Base portrait', icon: ScanFace, css: '' },
  refNode: { title: 'Reference', icon: ImagePlus, css: '' },
  editNode: { title: 'MiniMax H3 Image', icon: WandSparkles, css: 'lookForm' },
  previewNode: { title: 'Preview', icon: Image, css: 'lookPreview' },
};
type Key = keyof typeof labels;
const ids = Object.keys(labels) as Key[];
interface Board {
  content: Record<Key, ReactNode>;
  linked: boolean;
  setLinked: (enabled: boolean) => void;
}
const FlowContext = createContext<Board | null>(null);
type StudioNode = Node<{ kind: Key }, 'studio'>;
const compact = matchMedia('(max-width: 920px)');
const subscribe = (fn: () => void) => {
  compact.addEventListener('change', fn);
  return () => compact.removeEventListener('change', fn);
};

function Port({
  id,
  input = false,
  optional = false,
}: {
  id: string;
  input?: boolean;
  optional?: boolean;
}) {
  const { linked, setLinked } = useContext(FlowContext)!;
  const toggle = () => setLinked(!linked);
  return (
    <Handle
      id={id}
      type={input ? 'target' : 'source'}
      position={input ? Position.Left : Position.Right}
      ref={(node) => {
        if (node) node.id = id;
      }}
      isConnectable={optional}
      isConnectableStart={optional && !input}
      className={'port ' + (input ? 'in' : 'out')}
      {...(optional
        ? {
            role: 'button',
            tabIndex: 0,
            'aria-pressed': linked,
            'aria-label': input ? 'Toggle reference input' : 'Connect or disconnect reference',
            title: input ? 'Connect or disconnect reference' : 'Click or drag to the reference input',
            onClick: toggle,
            onKeyDown: (event: React.KeyboardEvent) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                toggle();
              }
            },
          }
        : {})}
    />
  );
}

function Panel({ kind, ports }: { kind: Key; ports: boolean }) {
  const { content } = useContext(FlowContext)!;
  const { title, icon, css } = labels[kind];
  return (
    <div id={kind} className={'node ' + css}>
      <div className="nodeHead">
        <Icon as={icon} />
        {title}
      </div>
      {ports && (
        <>
          {kind === 'identityNode' && <Port id="baseOut" />}
          {kind === 'refNode' && <Port id="refOut" optional />}
          {kind === 'editNode' && (
            <>
              <Port id="baseIn" input />
              <Port id="refIn" input optional />
              <Port id="editOut" />
            </>
          )}
          {kind === 'previewNode' && <Port id="resultIn" input />}
        </>
      )}
      {content[kind]}
    </div>
  );
}
const nodeTypes = { studio: ({ data }: NodeProps<StudioNode>) => <Panel kind={data.kind} ports /> };
const connections: Edge[] = [
  {
    id: 'baseWire',
    source: 'identityNode',
    sourceHandle: 'baseOut',
    target: 'editNode',
    targetHandle: 'baseIn',
    style: { stroke: '#cb714a', strokeWidth: 2 },
  },
  {
    id: 'resultWire',
    source: 'editNode',
    sourceHandle: 'editOut',
    target: 'previewNode',
    targetHandle: 'resultIn',
    style: { stroke: '#6e75af', strokeWidth: 2 },
  },
  {
    id: 'guideWire',
    source: 'refNode',
    sourceHandle: 'refOut',
    target: 'editNode',
    targetHandle: 'refIn',
    style: { stroke: '#418a7c', strokeWidth: 2 },
  },
];
const fixed = connections.slice(0, 2);

// Use the same panels at phone widths. The guide button works without a precision drag.
export function FlowBoard({ reset, ...board }: Board & { reset: number }) {
  const stacked = useSyncExternalStore(subscribe, () => compact.matches);
  return (
    <FlowContext.Provider value={board}>
      {stacked ? (
        <div id="board" className={'lookGrid' + (board.linked ? ' linked' : '')}>
          {ids.map((kind) => (
            <Panel kind={kind} key={kind} ports={false} />
          ))}
        </div>
      ) : (
        <DesktopGraph reset={reset} />
      )}
    </FlowContext.Provider>
  );
}

function DesktopGraph({ reset }: { reset: number }) {
  const { linked, setLinked } = useContext(FlowContext)!;
  const target = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [sizes, measure] = useState<Partial<Record<Key, { width: number; height: number }>>>({});
  const [moved, move] = useState<Record<string, XYPosition>>({});
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => setWidth(target.current?.clientWidth ?? 0));
    observer.observe(target.current!);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    move({});
  }, [reset, width]);
  const heights = {
    identityNode: sizes.identityNode?.height ?? 260,
    refNode: sizes.refNode?.height ?? 180,
    editNode: sizes.editNode?.height ?? 600,
    previewNode: sizes.previewNode?.height ?? 440,
  };
  const pair = heights.identityNode + 22 + heights.refNode;
  const height = Math.max(heights.editNode, heights.previewNode, pair) + 38;
  // Preserve React Flow's measured dimensions so it never hides a focused input
  // while reconciling a controlled node after a field edit or a resize.
  const nodes = useMemo(() => {
    const pad = width < 1050 ? 18 : 26;
    const gap = width < 1050 ? 35 : Math.min(76, width * 0.055);
    const available = Math.max(510, width - 2 * (gap + pad));
    const left = available * (width < 1050 ? 0.25 : 0.257);
    const center = available * (width < 1050 ? 0.402 : 0.358);
    const right = available - left - center;
    const layout: Record<Key, [number, number, number]> = {
      identityNode: [pad, (height - pair) / 2, left],
      refNode: [pad, (height - pair) / 2 + heights.identityNode + 22, left],
      editNode: [pad + left + gap, (height - heights.editNode) / 2, center],
      previewNode: [pad + left + gap * 2 + center, (height - heights.previewNode) / 2, right],
    };
    return ids.map<StudioNode>((kind) => {
      const [x, y, w] = layout[kind];
      const pos = moved[kind] ?? { x, y };
      return {
        id: kind,
        data: { kind },
        type: 'studio',
        dragHandle: '.nodeHead',
        style: { width: w },
        measured: sizes[kind],
        position: {
          x: Math.max(8, Math.min(pos.x, width - w - 8)),
          y: Math.max(8, Math.min(pos.y, height - heights[kind] - 8)),
        },
      };
    });
  }, [width, sizes, moved]);
  const change: OnNodesChange<StudioNode> = (updates) => {
    for (const update of updates) {
      if (update.type === 'position' && update.position) {
        const pos = update.position;
        move((prev) => ({ ...prev, [update.id]: pos }));
      }
      if (update.type === 'dimensions' && update.dimensions) {
        const size = update.dimensions;
        const id = update.id as Key;
        measure((prev) =>
          prev[id]?.height === size.height && prev[id]?.width === size.width
            ? prev
            : { ...prev, [id]: size }
        );
      }
    }
  };
  return (
    <div
      id="board"
      ref={target}
      className={'flow-board' + (linked ? ' linked' : '')}
      style={{ height: height + 2 }}
    >
      {width > 0 && (
        <ReactFlow<StudioNode>
          nodes={nodes}
          edges={linked ? connections : fixed}
          nodeTypes={nodeTypes}
          onNodesChange={change}
          onConnect={() => setLinked(true)}
          isValidConnection={(c) => c.sourceHandle === 'refOut' && c.targetHandle === 'refIn'}
          connectionLineStyle={{ stroke: '#418a7c', strokeDasharray: '6 4', strokeWidth: 2 }}
          deleteKeyCode={null}
          panOnDrag={false}
          panOnScroll={false}
          preventScrolling={false}
          autoPanOnNodeDrag={false}
          autoPanOnConnect={false}
          zoomOnDoubleClick={false}
          zoomOnPinch={false}
          zoomOnScroll={false}
          nodesFocusable={false}
          edgesFocusable={false}
          edgesReconnectable={false}
          elementsSelectable={false}
          connectOnClick={false}
          nodeDragThreshold={2}
        />
      )}
    </div>
  );
}
