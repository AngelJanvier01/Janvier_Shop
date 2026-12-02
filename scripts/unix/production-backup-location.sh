#!/usr/bin/env bash

# Resolve symlinks, including existing ancestors of a new directory.
production_backup_location() {
  local deployment_root="$1" requested="$2" resolved
  if [[ "${requested}" != /* ]]; then
    echo "La ruta de respaldos debe ser absoluta." >&2
    return 1
  fi
  deployment_root="$(realpath -e -- "${deployment_root}")" || return 1
  resolved="$(realpath -m -- "${requested}")" || return 1
  case "${resolved}/" in
    //|"${deployment_root}/"*)
      echo "La ruta de respaldos debe estar fuera del contexto Docker del proyecto." >&2
      return 1
      ;;
  esac
  # An ancestor of the repository is also unsafe for recursive storage tools.
  if [[ "${deployment_root}/" == "${resolved}/"* ]]; then
    echo "Usa un directorio exclusivo para respaldos." >&2
    return 1
  fi
  printf '%s\n' "${resolved}"
}
