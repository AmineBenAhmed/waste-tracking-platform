DO $$
BEGIN
  EXECUTE format('GRANT %I TO CURRENT_USER', 'wtp_app');
END
$$;
