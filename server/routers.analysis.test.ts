import { describe, expect, it, vi } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

// Mock dependencies
vi.mock("./db.queries", () => ({
  createChatSession: vi.fn().mockResolvedValue({ id: 123 }),
  getSessionMessages: vi.fn().mockResolvedValue([]),
  addMessage: vi.fn().mockResolvedValue({ id: 456 }),
  getOrCreateAnalyzedRepo: vi.fn().mockResolvedValue({ id: 789 }),
  getRepoMetadata: vi.fn().mockResolvedValue(null),
  createRepoMetadata: vi.fn().mockResolvedValue({ id: 101 }),
  trackUserQuery: vi.fn().mockResolvedValue({ id: 202 }),
  getUserChatSessions: vi.fn().mockResolvedValue([]),
  getChatSession: vi.fn().mockImplementation((id) => {
    // Simulate finding a session for valid IDs, and null for others
    if (id === 99999) return Promise.resolve(null);
    return Promise.resolve({ id, userId: 1 });
  }),
}));

vi.mock("./services/github", async () => {
  const actual = await vi.importActual<typeof import("./services/github")>("./services/github");
  return {
    ...actual,
    fetchRepositoryMetadata: vi.fn().mockResolvedValue({
      owner: "facebook",
      name: "react",
      description: "A JavaScript library for building user interfaces",
      url: "https://github.com/facebook/react",
      stars: 200000,
      forks: 40000,
      language: "JavaScript",
      topics: ["react", "javascript", "ui"],
    }),
    fetchRepositoryTree: vi.fn().mockResolvedValue([
      { name: "README.md", path: "README.md", type: "file" },
      { name: "package.json", path: "package.json", type: "file" },
    ]),
    fetchFileContent: vi.fn().mockResolvedValue("# React"),
    fetchUserProfile: vi.fn().mockResolvedValue({
      login: "torvalds",
      name: "Linus Torvalds",
      bio: "Creator of Linux",
      avatar_url: "https://avatars.githubusercontent.com/u/1024?v=4",
      public_repos: 100,
      followers: 200000,
      following: 0,
    }),
    fetchUserRepositories: vi.fn().mockResolvedValue([
      {
        owner: "torvalds",
        name: "linux",
        description: "Linux kernel source tree",
        url: "https://github.com/torvalds/linux",
        stars: 150000,
        forks: 50000,
        language: "C",
      },
    ]),
    detectTechnologies: vi.fn().mockResolvedValue({
      languages: ["JavaScript", "TypeScript"],
      frameworks: ["React"],
      tools: [],
    }),
  };
});

vi.mock("./services/gemini", () => ({
  analyzeRepository: vi.fn().mockResolvedValue("Mock repository analysis"),
  analyzeUserProfile: vi.fn().mockResolvedValue("Mock user profile analysis"),
  performEnhancedAnalysis: vi.fn().mockResolvedValue("Mock enhanced analysis"),
  generateChatResponse: vi.fn().mockResolvedValue("Mock chat response"),
}));

type AuthenticatedUser = NonNullable<TrpcContext["user"]>;

function createAuthContext(): { ctx: TrpcContext } {
  const user: AuthenticatedUser = {
    id: 1,
    openId: "test-user",
    email: "test@example.com",
    name: "Test User",
    loginMethod: "manus",
    role: "user",
    createdAt: new Date(),
    updatedAt: new Date(),
    lastSignedIn: new Date(),
  };

  const ctx: TrpcContext = {
    user,
    req: {
      protocol: "https",
      headers: {},
    } as TrpcContext["req"],
    res: {
      clearCookie: () => {},
    } as TrpcContext["res"],
  };

  return { ctx };
}

describe("Analysis Router", () => {
  describe("analyzeRepository", () => {
    it("rejects invalid repository URLs", async () => {
      const { ctx } = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      try {
        await caller.analysis.analyzeRepository({ repoUrl: "invalid-url" });
        expect.fail("Should have thrown an error");
      } catch (error: unknown) {
        if (error instanceof Error) {
          expect(error.message).toContain("Invalid GitHub repository URL");
        }
      }
    });

    it("accepts valid GitHub URLs", async () => {
      const { ctx } = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      const result = await caller.analysis.analyzeRepository({
        repoUrl: "https://github.com/facebook/react",
      });

      expect(result).toHaveProperty("sessionId");
      expect(result).toHaveProperty("repoName");
      expect(result.repoName).toBe("facebook/react");
    });

    it("accepts owner/repo format", async () => {
      const { ctx } = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      const result = await caller.analysis.analyzeRepository({
        repoUrl: "facebook/react",
      });

      expect(result).toHaveProperty("sessionId");
      expect(result.repoName).toBe("facebook/react");
    });
  });

  describe("analyzeUser", () => {
    it("rejects empty username", async () => {
      const { ctx } = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      try {
        await caller.analysis.analyzeUser({ username: "" });
        expect.fail("Should have thrown an error");
      } catch (error: unknown) {
        if (error instanceof Error) {
          expect(error.message).toBeDefined();
        }
      }
    });

    it("accepts valid GitHub username", async () => {
      const { ctx } = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      const result = await caller.analysis.analyzeUser({ username: "torvalds" });

      expect(result).toHaveProperty("sessionId");
      expect(result).toHaveProperty("username");
      expect(result.username).toBe("torvalds");
    });
  });
});

describe("Chat Router", () => {
  describe("getSessions", () => {
    it("returns array of sessions for authenticated user", async () => {
      const { ctx } = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      const sessions = await caller.chat.getSessions();
      expect(Array.isArray(sessions)).toBe(true);
    });
  });

  describe("getMessages", () => {
    it("rejects access to non-existent session", async () => {
      const { ctx } = createAuthContext();
      const caller = appRouter.createCaller(ctx);

      try {
        await caller.chat.getMessages({ sessionId: 99999 });
        expect.fail("Should have thrown an error");
      } catch (error: unknown) {
        if (error instanceof Error) {
          expect(error.message).toContain("Access denied to this session");
        }
      }
    });
  });
});
