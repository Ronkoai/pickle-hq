#!/bin/sh
# Report one workflow log; --dry-run never invokes curl.
set -eu
usage() {
  cat <<'HELP'
Usage: scripts/orca-report.sh [options] <workflow_id> [role] [zone] [message]
Message defaults to stdin. Role: orca-codex; zone: studio; agent: Orca.
Options: --dry-run, --stage <stage>, --artifact-url <url>, --agent <name>, -h, --help
Use -- to stop option parsing. Options may also follow positional arguments.
Environment: SB_URL > SUPABASE_URL > js/config.js supabaseUrl;
SB_ANON_KEY > SUPABASE_ANON_KEY > js/config.js supabaseAnonKey;
ROOM_CODE defaults to gannali-work. Empty overrides use the next default.
HELP
}
fail() { printf '%s\n' "$*" >&2; usage >&2; exit 2; }
dry_run=false
stage=
artifact=
agent=Orca
count=0
options=true
while [ "$#" -gt 0 ]; do
  if [ "$options" = true ]; then
    case "$1" in
      -h|--help) usage; exit 0 ;;
      --dry-run) dry_run=true; shift; continue ;;
      --stage|--artifact-url|--agent)
        option=$1
        [ "$#" -ge 2 ] || fail "Missing value for $option"
        case "$2" in -*) fail "Missing value for $option" ;; esac
        case "$option" in
          --stage) stage=$2 ;;
          --artifact-url) artifact=$2 ;;
          --agent) agent=$2 ;;
        esac
        shift 2; continue ;;
      --) options=false; shift; continue ;;
      -*) fail "Unknown option: $1" ;;
    esac
  fi
  count=$((count + 1))
  case "$count" in
    1) workflow=$1 ;;
    2) role=$1 ;;
    3) zone=$1 ;;
    4) message=$1 ;;
    *) fail 'Too many arguments' ;;
  esac
  shift
done
[ "$count" -ge 1 ] && [ -n "$workflow" ] || fail 'workflow_id is required'
role=${role:-orca-codex}
zone=${zone:-studio}
case "$zone" in
  workroom) zone=studio; printf '%s\n' 'workroom is mapped to studio' >&2 ;;
  lounge|meeting|studio|command) ;;
  *) fail "Invalid zone: $zone" ;;
esac
case "$stage" in
  ''|proposal|discussion|plan_review|production|final_review|published) ;;
  *) printf '%s\n' "Invalid stage: $stage; using an empty stage" >&2; stage= ;;
esac
if [ "$count" -lt 4 ]; then
  [ ! -t 0 ] || fail 'message or stdin is required'
  # A sentinel preserves trailing newlines through command substitution.
  message=$(cat; printf '.')
  message=${message%.}
fi
[ -n "$message" ] || fail 'message or stdin is required'
script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
config=$script_dir/../js/config.js
config_value() {
  sed -n "s/^[[:space:]]*$1:[[:space:]]*\"\([^\"]*\)\".*/\1/p" "$config" | head -n 1
}
sb_url=${SB_URL:-${SUPABASE_URL:-$(config_value supabaseUrl)}}
sb_key=${SB_ANON_KEY:-${SUPABASE_ANON_KEY:-$(config_value supabaseAnonKey)}}
[ -n "$sb_url" ] && [ -n "$sb_key" ] || fail 'Supabase URL and anonymous key are required'
case "$sb_url" in https://?*|http://?*) ;; *) fail 'Supabase URL must use http or https' ;; esac
room=${ROOM_CODE:-gannali-work}
id=orca-$(date +%s)-$$
# Both encoders accept bytes on stdin and preserve trailing newlines.
json_string() {
  if command -v jq >/dev/null 2>&1; then
    jq -Rs .
  else
    LC_ALL=C awk 'BEGIN {
      printf "\""; for (i=1;i<32;i++) control[sprintf("%c",i)]=sprintf("\\u%04x",i)
    }
    {
      if (NR>1) printf "\\n"
      for (i=1;i<=length($0);i++) {
        c=substr($0,i,1)
        if(c=="\\") printf "\\\\"
        else if(c=="\"") printf "\\\""
        else if(c in control) printf "%s",control[c]
        else printf "%s",c
      }
    }
    END { printf "\"" }'
  fi
}
# Add a sentinel record so awk can distinguish a final newline from EOF.
quote() {
  if command -v jq >/dev/null 2>&1; then
    printf '%s' "$1" | json_string
  else
    encoded=$(printf '%s.' "$1" | json_string)
    printf '%s\n' "${encoded%.*}\""
  fi
}
payload=$(printf '{"id":%s,"workflow_id":%s,"room_code":%s,"stage":%s,"zone":%s,"agent_name":%s,"agent_role":%s,"message":%s,"artifact_url":%s}' \
  "$(quote "$id")" "$(quote "$workflow")" "$(quote "$room")" "$(quote "$stage")" \
  "$(quote "$zone")" "$(quote "$agent")" "$(quote "$role")" "$(quote "$message")" "$(quote "$artifact")")
url=${sb_url%/}/rest/v1/office_workflow_logs
if [ "$dry_run" = true ]; then
  printf '%s\n%s\n' "$url" "$payload"
  exit 0
fi
command -v curl >/dev/null 2>&1 || { printf '%s\n' 'curl is required to POST logs' >&2; exit 3; }
response=$(mktemp "${TMPDIR:-/tmp}/orca-report.XXXXXX") || exit 1
trap 'rm -f "$response"' 0
trap 'exit 1' HUP INT TERM
if status=$(curl --silent --show-error --connect-timeout 10 --max-time 30 \
  --output "$response" --write-out '%{http_code}' \
  --request POST "$url" --header "apikey: $sb_key" \
  --header "Authorization: Bearer $sb_key" --header 'Content-Type: application/json' \
  --header 'Prefer: return=minimal' --data-binary "$payload"); then
  case "$status" in
    2??) printf 'ok: %s\n' "$id" ;;
    *) cat "$response" >&2; printf '\nHTTP %s\n' "$status" >&2
       if [ "$status" = 409 ]; then printf '%s\n' '존재하는 workflow_id를 쓰세요' >&2; fi
       exit 1 ;;
  esac
else
  cat "$response" >&2
  printf '\nNetwork request failed\n' >&2
  exit 1
fi
