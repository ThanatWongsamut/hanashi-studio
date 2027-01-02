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
import { flushSync } from 'react-dom';
import {
  ReactFlow,
  Handle,
  Position,
  useUpdateNodeInternals,
  type NodeProps,
  type Edge,
  type OnNodesChange,
} from '@xyflow/react';
import { ScanFace, ImagePlus, WandSparkles, Image } from 'lucide-react';
import type { AdapterKind, LookAdapter } from '@hanashi/contracts';
import { adapterTitle } from '@hanashi/domain';
import { Icon } from '../../components/Modal.tsx';
import { patchAdapter } from './adapter-state.ts';
import {
  layoutNodes,
  type FixedKey,
  type NodeKey,
  type StudioNode,
  type NodeSizes,
  type Positions,
} from './flow-layout.ts';

const labels = {
  identityNode: { title: 'Base portrait', icon: ScanFace, css: '' },
  refNode: { title: 'Reference', icon: ImagePlus, css: '' },
  editNode: { title: 'Look settings', icon: WandSparkles, css: 'lookForm' },
  previewNode: { title: 'Preview', icon: Image, css: 'lookPreview' },
};
interface Board {
  content: Record<FixedKey, ReactNode>;
  adapters: LookAdapter[];
  renderAdapter: (node: LookAdapter) => ReactNode;
  linked: boolean;
  setLinked: (enabled: boolean) => void;
}
const FlowContext = createContext<Board | null>(null);
const compact = matchMedia('(max-width: 920px)');
const subscribe = (fn: () => void) => {
  compact.addEventListener('change', fn);
  return () => compact.removeEventListener('change', fn);
};

function Port({
  id,
  input = false,
  adapter,
  reference = false,
}: {
  id: string;
  input?: boolean;
  adapter?: LookAdapter;
  reference?: boolean;
}) {
  const { linked, setLinked } = useContext(FlowContext)!;
  const optional = !!adapter || reference;
  const enabled = adapter ? adapter.enabled : linked;
  const toggle = () =>
    adapter ? patchAdapter(adapter.kind, { enabled: !enabled }) : setLinked(!enabled);
  const title = adapter ? adapterTitle(adapter.kind) : 'reference';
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
      className={'port ' + (input ? 'in' : 'out') + (adapter ? ' adapterPort' : '')}
      {...(optional
        ? {
            role: 'button',
            tabIndex: 0,
            'aria-pressed': enabled,
            'aria-label': 'Toggle ' + title + (input ? ' input' : ' output'),
            title: input ? 'Toggle ' + title : 'Click or drag to the ' + title + ' input',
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
// Anchor each handle to its own row so opening a section or adding another
// node cannot make a wire point at the neighboring feature.
export function AdapterInputPort({ node }: { node: LookAdapter }) {
  const stacked = useSyncExternalStore(subscribe, () => compact.matches);
  return stacked ? null : <Port id={node.kind + 'In'} input adapter={node} />;
}
function Panel({ kind, ports }: { kind: NodeKey; ports: boolean }) {
  const { content, adapters, renderAdapter } = useContext(FlowContext)!;
  if (!(kind in labels)) {
    const node = adapters.find((a) => a.kind === kind);
    if (!node) return null;
    return (
      <div id={'adapter-' + kind} className={'node adapterNode' + (node.enabled ? '' : ' bypassed')}>
        {ports && <Port id={kind + 'Out'} adapter={node} />}
        {renderAdapter(node)}
      </div>
    );
  }
  const key = kind as FixedKey;
  const { title, icon, css } = labels[key];
  return (
    <div id={kind} className={'node ' + css}>
      <div className="nodeHead">
        <Icon as={icon} />
        {title}
      </div>
      {ports && (
        <>
          {kind === 'identityNode' && <Port id="baseOut" />}
          {kind === 'refNode' && <Port id="refOut" reference />}
          {kind === 'editNode' && (
            <>
              <Port id="baseIn" input />
              <Port id="refIn" input reference />
              {content.previewNode && <Port id="editOut" />}
            </>
          )}
          {kind === 'previewNode' && <Port id="resultIn" input />}
        </>
      )}
      {content[key]}
    </div>
  );
}

function DesktopNode({ data }: NodeProps<StudioNode>) {
  const { adapters, content } = useContext(FlowContext)!;
  const preview = !!content.previewNode;
  const kinds = adapters.map((a) => a.kind).join(',');
  const update = useUpdateNodeInternals();
  useLayoutEffect(() => {
    if (data.kind === 'editNode') update('editNode');
  }, [kinds, data.kind, update, preview]);
  return <Panel kind={data.kind} ports />;
}
const nodeTypes = { studio: DesktopNode };
function wire(
  source: string,
  sourceHandle: string,
  target: string,
  targetHandle: string,
  stroke: string
): Edge {
  return {
    id: source + '-' + target,
    source,
    sourceHandle,
    target,
    targetHandle,
    style: { stroke, strokeWidth: 2 },
  };
}
const identity = wire('identityNode', 'baseOut', 'editNode', 'baseIn', '#cb714a');
const result = wire('editNode', 'editOut', 'previewNode', 'resultIn', '#6e75af');
const guide = wire('refNode', 'refOut', 'editNode', 'refIn', '#418a7c');

export function FlowBoard({ reset, ...board }: Board & { reset: number }) {
  const stacked = useSyncExternalStore(subscribe, () => compact.matches);
  const classes = (board.linked ? ' linked' : '') + (board.adapters.length ? ' withAdapters' : '');
  return (
    <FlowContext.Provider value={board}>
      {stacked ? (
        <div id="board" className={'lookGrid' + classes}>
          <Panel kind="identityNode" ports={false} />
          <Panel kind="refNode" ports={false} />
          {board.adapters.map((node) => (
            <Panel kind={node.kind} key={node.kind} ports={false} />
          ))}
          <Panel kind="editNode" ports={false} />
          {board.content.previewNode && <Panel kind="previewNode" ports={false} />}
        </div>
      ) : (
        <DesktopGraph reset={reset} classes={classes} />
      )}
    </FlowContext.Provider>
  );
}

function DesktopGraph({ reset, classes }: { reset: number; classes: string }) {
  const { linked, setLinked, adapters, content } = useContext(FlowContext)!;
  const preview = !!content.previewNode;
  const target = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [sizes, measure] = useState<NodeSizes>({});
  const [moved, move] = useState<Positions>({});
  const pending = useRef<NodeSizes>({});
  const frame = useRef(0);
  // React Flow measures children in a ResizeObserver. Commit the parent size
  // before the next observer delivery, even if several nodes changed at once.
  function scheduleLayout() {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const updates = pending.current;
      pending.current = {};
      const keys = Object.keys(updates) as NodeKey[];
      const nextWidth = target.current?.clientWidth ?? 0;
      flushSync(() => {
        setWidth(nextWidth);
        if (keys.length)
          measure((previous) => {
            const changed = keys.some(
              (id) =>
                previous[id]?.width !== updates[id]?.width ||
                previous[id]?.height !== updates[id]?.height
            );
            return changed ? { ...previous, ...updates } : previous;
          });
      });
    });
  }
  useLayoutEffect(() => {
    const observer = new ResizeObserver(scheduleLayout);
    observer.observe(target.current!);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, []);
  const order = adapters.map((node) => node.kind).join(',');
  useLayoutEffect(() => {
    move({});
  }, [reset, width, order]);
  const { nodes, height } = useMemo(
    () => layoutNodes(width, order ? (order.split(',') as AdapterKind[]) : [], sizes, moved, preview),
    [width, sizes, moved, order, preview]
  );
  const edges = [
    identity,
    ...(preview ? [result] : []),
    ...(linked ? [guide] : []),
    ...adapters
      .filter((a) => a.enabled)
      .map(({ kind }) => wire(kind, kind + 'Out', 'editNode', kind + 'In', '#996134')),
  ];
  const change: OnNodesChange<StudioNode> = (updates) => {
    for (const update of updates) {
      if (update.type === 'position' && update.position) {
        const pos = update.position;
        move((prev) => ({ ...prev, [update.id]: pos }));
      }
      if (update.type === 'dimensions' && update.dimensions) {
        pending.current[update.id as NodeKey] = update.dimensions;
        scheduleLayout();
      }
    }
  };
  return (
    <div id="board" ref={target} className={'flow-board' + classes} style={{ height: height + 2 }}>
      {width > 0 && (
        <ReactFlow<StudioNode>
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={change}
          onConnect={(c) => {
            if (c.sourceHandle === 'refOut') setLinked(true);
            else {
              const node = adapters.find((n) => n.kind === c.source);
              if (node) patchAdapter(node.kind, { enabled: true });
            }
          }}
          isValidConnection={(c) =>
            c.target === 'editNode' &&
            ((c.sourceHandle === 'refOut' && c.targetHandle === 'refIn') ||
              adapters.some(
                (n) =>
                  n.kind === c.source &&
                  c.sourceHandle === n.kind + 'Out' &&
                  c.targetHandle === n.kind + 'In'
              ))
          }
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
