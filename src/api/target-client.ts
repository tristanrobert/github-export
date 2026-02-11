export interface TargetRepo {
  id: number;
  name: string;
  clone_url: string;
  ssh_url: string;
  html_url: string;
}
export interface CreateRepoOption {
  name: string;
  description?: string;
  private?: boolean;
  auto_init?: boolean;
  default_branch?: string;
}
export interface TargetClientOptions {
  token: string;
  org: string;
  baseUrl?: string;
}
export interface TargetClient {
    repoExists(repoName: string): Promise<boolean>;
    getRepo(repoName: string): Promise<TargetRepo | null>;
    createRepo(options: CreateRepoOption): Promise<TargetRepo>;
    ensureRepo(
        repoName: string,
        description?: string,
        isPrivate?: Boolean,
      ): Promise<{ repo: TargetRepo; alreadyExisted: boolean }>
}