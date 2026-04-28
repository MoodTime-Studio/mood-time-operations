#!/bin/bash
# Moves non-essential files on the Desktop into an "archive" subfolder.

DESKTOP="$HOME/Desktop"
ARCHIVE="$DESKTOP/archive"

if [ ! -d "$DESKTOP" ]; then
  echo "Desktop directory not found: $DESKTOP"
  exit 1
fi

mkdir -p "$ARCHIVE"

# File extensions considered non-essential
NON_ESSENTIAL_EXTS=("tmp" "log" "bak" "old" "swp" "DS_Store" "lnk" "url" "crdownload" "part")

moved=0
for ext in "${NON_ESSENTIAL_EXTS[@]}"; do
  for file in "$DESKTOP"/*."$ext"; do
    [ -f "$file" ] || continue
    mv "$file" "$ARCHIVE/"
    echo "Moved: $(basename "$file")"
    ((moved++))
  done
done

if [ "$moved" -eq 0 ]; then
  echo "No non-essential files found on Desktop."
else
  echo "Done. $moved file(s) moved to $ARCHIVE"
fi
