CREATE TABLE sara_articles (
  id uuid PRIMARY KEY,
  title text NOT NULL,
  content_hash text NOT NULL UNIQUE,
  page_count integer NOT NULL CHECK (page_count BETWEEN 1 AND 60),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sara_article_passages (
  article_id uuid NOT NULL REFERENCES sara_articles(id) ON DELETE CASCADE,
  ordinal integer NOT NULL,
  page integer NOT NULL,
  body text NOT NULL,
  search_terms text[] NOT NULL,
  lexical_vector real[] NOT NULL CHECK (cardinality(lexical_vector) = 384),
  PRIMARY KEY (article_id, ordinal)
);
CREATE INDEX sara_article_passages_terms_idx ON sara_article_passages USING gin (search_terms);
