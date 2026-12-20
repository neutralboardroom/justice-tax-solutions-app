#!/bin/sh
set -eu
for pair in 'favicon-32 32' 'apple-touch-icon 180' 'icon-512 512'; do
 set -- $pair
 inkscape public/brand-mark.svg --export-width="$2" --export-height="$2" --export-filename="public/$1.png" 2>/dev/null
done
inkscape public/logo.svg --export-width=520 --export-filename=public/email-logo.png 2>/dev/null
inkscape public/logo.svg --export-width=638 --export-filename=public/marketing-logo.png 2>/dev/null
