import { handle, json, octo } from "@/lib/api";

export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  const o = await octo();
  const { data } = await o.repos.listForAuthenticatedUser({
    sort: "pushed",
    per_page: 100,
    affiliation: "owner,collaborator,organization_member",
  });
  return json({
    repos: data.map((r) => ({
      full_name: r.full_name,
      default_branch: r.default_branch,
      private: r.private,
      can_push: r.permissions?.push ?? false,
    })),
  });
});
