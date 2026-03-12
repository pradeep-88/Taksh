import { create } from 'zustand';

interface Node {
    id: string;
    type: string;
    position: { x: number; y: number };
    data: Record<string, unknown>;
}

interface Edge {
    id: string;
    source: string;
    target: string;
    sourceHandle?: string;
    targetHandle?: string;
}

interface WorkflowState {
    id: string | null;
    name: string;
    description: string;
    status: string;
    nodes: Node[];
    edges: Edge[];
    selectedNodeId: string | null;
    isDirty: boolean;
    isSaving: boolean;

    // Actions
    setWorkflow: (data: { id: string; name: string; description?: string; status: string; graph: { nodes: Node[]; edges: Edge[] } }) => void;
    setNodes: (nodes: Node[]) => void;
    setEdges: (edges: Edge[]) => void;
    addNode: (node: Node) => void;
    updateNode: (nodeId: string, data: Partial<Node['data']>) => void;
    removeNode: (nodeId: string) => void;
    addEdge: (edge: Edge) => void;
    removeEdge: (edgeId: string) => void;
    selectNode: (nodeId: string | null) => void;
    setName: (name: string) => void;
    setIsSaving: (saving: boolean) => void;
    setIsDirty: (dirty: boolean) => void;
    getGraph: () => { nodes: Node[]; edges: Edge[] };
}

export const useWorkflowStore = create<WorkflowState>((set, get) => ({
    id: null,
    name: 'Untitled Workflow',
    description: '',
    status: 'DRAFT',
    nodes: [],
    edges: [],
    selectedNodeId: null,
    isDirty: false,
    isSaving: false,

    setWorkflow: (data) => set({
        id: data.id,
        name: data.name,
        description: data.description || '',
        status: data.status,
        nodes: data.graph.nodes,
        edges: data.graph.edges,
        isDirty: false,
    }),

    setNodes: (nodes) => set({ nodes, isDirty: true }),
    setEdges: (edges) => set({ edges, isDirty: true }),

    addNode: (node) => set((state) => ({ nodes: [...state.nodes, node], isDirty: true })),

    updateNode: (nodeId, data) => set((state) => ({
        nodes: state.nodes.map((n) => n.id === nodeId ? { ...n, data: { ...n.data, ...data } } : n),
        isDirty: true,
    })),

    removeNode: (nodeId) => set((state) => ({
        nodes: state.nodes.filter((n) => n.id !== nodeId),
        edges: state.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
        selectedNodeId: state.selectedNodeId === nodeId ? null : state.selectedNodeId,
        isDirty: true,
    })),

    addEdge: (edge) => set((state) => ({ edges: [...state.edges, edge], isDirty: true })),
    removeEdge: (edgeId) => set((state) => ({ edges: state.edges.filter((e) => e.id !== edgeId), isDirty: true })),
    selectNode: (nodeId) => set({ selectedNodeId: nodeId }),
    setName: (name) => set({ name, isDirty: true }),
    setIsSaving: (isSaving) => set({ isSaving }),
    setIsDirty: (isDirty) => set({ isDirty }),
    getGraph: () => ({ nodes: get().nodes, edges: get().edges }),
}));
