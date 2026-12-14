#!/bin/sh
set -e

# Render memberi port lewat $PORT
PORT="${PORT:-8080}"
sed -i "s/Listen 80$/Listen ${PORT}/" /etc/apache2/ports.conf
sed -i "s/<VirtualHost \*:80>/<VirtualHost *:${PORT}>/" /etc/apache2/sites-available/000-default.conf

mkdir -p storage/framework/cache storage/framework/sessions storage/framework/views storage/logs storage/app/private
chown -R www-data:www-data storage bootstrap/cache

# Migrasi tanpa seed (tidak pernah migrate:fresh di database online)
php artisan migrate --force
php artisan simsar:admin --dari-env
php artisan config:cache
php artisan route:cache

exec apache2-foreground
