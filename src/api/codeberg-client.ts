import pRetry from "p-retry";
import { CreateRepoOption, TargetClient, TargetClientOptions, TargetRepo } from "./target-client.js";

export class CodebergClient implements TargetClient {
  private token: string;
  private org: string;
  private baseUrl: string;

  constructor(options: TargetClientOptions) {
    this.token = options.token;
    this.org = options.org;
    this.baseUrl = options.baseUrl ?? "https://codeberg.org/api/v1";
  }

  private async request<T>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<T> {
    const url = `${this.baseUrl}${path}`;

    const response = await fetch(url, {
      method,
      headers: {
        Authorization: `token ${this.token}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!response.ok) {
      const errorText = await response.text();
      const error = new Error(
        `Codeberg API error: ${response.status} ${response.statusText} - ${errorText}`,
      );
      (error as any).status = response.status;
      (error as any).response = errorText;
      throw error;
    }

    const text = await response.text();
    return text ? JSON.parse(text) : ({} as T);
  }

  async repoExists(repoName: string): Promise<boolean> {
    try {
      await this.request("GET", `/repos/${this.org}/${repoName}`);
      return true;
    } catch (error: any) {
      if (error.status === 404) {
        return false;
      }
      throw error;
    }
  }

  async getRepo(repoName: string): Promise<TargetRepo | null> {
    try {
      return await this.request<TargetRepo>(
        "GET",
        `/repos/${this.org}/${repoName}`,
      );
    } catch (error: any) {
      if (error.status === 404) {
        return null;
      }
      throw error;
    }
  }

  async createRepo(options: CreateRepoOption): Promise<TargetRepo> {
    console.log(`Creating repo ${this.org}/${options.name}...`);
    return await pRetry(
      async () => {
        return await this.request<TargetRepo>(
          "POST",
          `/orgs/${this.org}/repos`,
          options,
        );
      },
      {
        retries: 3,
        onFailedAttempt: (error) => {
          console.warn(
            `Create repo attempt ${error.attemptNumber} failed: ${error.message}`,
          );
        },
      },
    );
  }

  async ensureRepo(
    repoName: string,
    description?: string,
    isPrivate = false,
  ): Promise<{ repo: TargetRepo; alreadyExisted: boolean }> {
    const existing = await this.getRepo(repoName);
    if (existing) {
      console.log(`Repository ${repoName} already exists on Codeberg`);
      return { repo: existing, alreadyExisted: true };
    }

    const repo = await this.createRepo({
      name: repoName,
      description: description ?? "",
      private: isPrivate,
      auto_init: false,
    });
    return { repo, alreadyExisted: false };
  }

  async deleteRepo(repoName: string): Promise<void> {
    console.log(`Deleting repo ${this.org}/${repoName}...`);
    await this.request("DELETE", `/repos/${this.org}/${repoName}`);
  }

  async updateRepo(
    repoName: string,
    updates: { description?: string; private?: boolean },
  ): Promise<TargetRepo> {
    return await this.request<TargetRepo>(
      "PATCH",
      `/repos/${this.org}/${repoName}`,
      updates,
    );
  }

  getCloneUrlWithAuth(repoName: string): string {
    return `https://${this.token}@codeberg.org/${this.org}/${repoName}.git`;
  }

  async listOrgRepos(): Promise<TargetRepo[]> {
    const allRepos: TargetRepo[] = [];
    let page = 1;
    const limit = 50;

    while (true) {
      const repos = await this.request<TargetRepo[]>(
        "GET",
        `/orgs/${this.org}/repos?page=${page}&limit=${limit}`,
      );

      if (repos.length === 0) {
        break;
      }

      allRepos.push(...repos);
      page++;

      if (repos.length < limit) {
        break;
      }
    }

    return allRepos;
  }
}
