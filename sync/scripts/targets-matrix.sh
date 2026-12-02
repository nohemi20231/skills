#!/usr/bin/env bash
# Turn sync/targets.yml into a GitHub Actions matrix: one JSON entry per
# repo and branch, with defaults filled in.
#
# Usage: targets-matrix.sh [sync/targets.yml]
set -euo pipefail

file="${1:-sync/targets.yml}"

# GitHub runners ship mikefarah/yq; the Python yq wrapper emits JSON by default.
if yq --version 2>&1 | grep -q mikefarah; then
  json="$(yq -o=json '.' "$file")"
else
  json="$(yq '.' "$file")"
fi

# A repo named without an owner belongs to this repo's owner, which Actions
# provides as GITHUB_REPOSITORY_OWNER.
jq -c --arg owner "${GITHUB_REPOSITORY_OWNER:-}" '
  [ (.targets // [])[] as $t
    | ( if ($t.repo | type) != "string"
        then error("each target needs repo: owner/name or name, got: \($t | tojson)")
        elif ($t.repo | test("^[^/]+/[^/]+$")) then $t.repo
        elif ($t.repo | test("^[^/]+$")) and $owner != "" then "\($owner)/\($t.repo)"
        elif ($t.repo | test("^[^/]+$"))
        then error("target \($t.repo) names no owner and GITHUB_REPOSITORY_OWNER is not set")
        else error("each target needs repo: owner/name or name, got: \($t | tojson)")
        end ) as $repo
    | ($t.branches // [""])[] as $branch
    | { repo: $repo,
        branch: $branch,
        skills: (if ($t.skills | type) == "array" then ($t.skills | join(",")) else ($t.skills // "all") end),
        dest: ($t.dest // ".claude/skills") } ]
' <<<"$json"
