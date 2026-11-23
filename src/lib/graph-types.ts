// Shapes shared by the server (which reads the OKF bundle) and the browser
// (which draws the knowledge graph and answers questions from it).

export type TrustTier = "unverified" | "machine-confirmed" | "human-reviewed";

export interface GraphNode {
  id: string; // OKF concept ID: file path inside the bundle, minus ".md"
  type: string; // OKF `type`: Course, Syllabus Unit, Topic, ...
  title: string;
  description?: string;
  tags: string[];
  status?: string;
  trust: TrustTier;
  generatedBy?: string;
  generatedAt?: string;
  sources: { id?: string; resource: string; title?: string }[];
  body: string;
}

export interface GraphEdge {
  source: string;
  target: string;
  label: string; // relationship, taken from the heading the link sits under
}

export interface KnowledgeGraph {
  title: string;
  okfVersion: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  issues: string[]; // conformance problems and broken links
  log: { date: string; entries: string[] }[];
}

export interface ClassroomRef {
  id: string;
  name: string;
  courses: string[];
}
