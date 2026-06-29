const NOTION_VERSION = "2022-06-28";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json"
};

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return json(204, {});
  }

  try {
    if (!process.env.NOTION_TOKEN || !process.env.NOTION_DATABASE_ID) {
      return json(500, { error: "NOTION_TOKEN or NOTION_DATABASE_ID is missing" });
    }

    if (event.httpMethod === "GET") {
      const pollId = clean(event.queryStringParameters && event.queryStringParameters.pollId, 160);
      if (!pollId) return json(400, { error: "pollId is required" });
      const votes = await listVotes(pollId);
      return json(200, { votes });
    }

    if (event.httpMethod === "POST") {
      const body = JSON.parse(event.body || "{}");
      const pollId = clean(body.pollId, 160);
      const vote = normalizeVote(body.vote);
      if (!pollId || !vote) return json(400, { error: "pollId and vote are required" });

      const saved = await upsertVote(pollId, vote);
      return json(200, { vote: saved });
    }

    return json(405, { error: "Method not allowed" });
  } catch (error) {
    return json(500, { error: error.message || "Unexpected error" });
  }
};

async function listVotes(pollId) {
  const pages = await queryVotes({
    filter: {
      property: "PollId",
      rich_text: { equals: pollId }
    },
    sorts: [{ property: "CreatedAt", direction: "ascending" }]
  });

  return pages.map(pageToVote).filter(Boolean);
}

async function upsertVote(pollId, vote) {
  const existing = await queryVotes({
    filter: {
      and: [
        { property: "PollId", rich_text: { equals: pollId } },
        { property: "Voter", rich_text: { equals: vote.voter } }
      ]
    },
    page_size: 1
  });

  const properties = voteProperties(pollId, vote);
  let page;
  if (existing[0]) {
    page = await notion(`/v1/pages/${existing[0].id}`, {
      method: "PATCH",
      body: JSON.stringify({ properties })
    });
  } else {
    page = await notion("/v1/pages", {
      method: "POST",
      body: JSON.stringify({
        parent: { database_id: process.env.NOTION_DATABASE_ID },
        properties
      })
    });
  }

  return pageToVote(page) || vote;
}

async function queryVotes(payload) {
  const results = [];
  let cursor;

  do {
    const page = await notion(`/v1/databases/${process.env.NOTION_DATABASE_ID}/query`, {
      method: "POST",
      body: JSON.stringify({
        page_size: 100,
        ...payload,
        start_cursor: cursor
      })
    });

    results.push(...(page.results || []));
    cursor = page.has_more ? page.next_cursor : null;
  } while (cursor);

  return results;
}

async function notion(path, options) {
  const response = await fetch(`https://api.notion.com${path}`, {
    ...options,
    headers: {
      "Authorization": `Bearer ${process.env.NOTION_TOKEN}`,
      "Notion-Version": NOTION_VERSION,
      "Content-Type": "application/json",
      ...(options && options.headers)
    }
  });

  const text = await response.text();
  const payload = text ? JSON.parse(text) : {};
  if (!response.ok) {
    throw new Error(payload.message || `Notion request failed with ${response.status}`);
  }
  return payload;
}

function voteProperties(pollId, vote) {
  const createdAt = vote.createdAt || new Date().toISOString();
  return {
    Name: title(`${pollId} - ${vote.voter}`),
    PollId: richText(pollId),
    Voter: richText(vote.voter),
    Answers: richText(JSON.stringify(vote.answers)),
    CreatedAt: { date: { start: createdAt } }
  };
}

function pageToVote(page) {
  const properties = page.properties || {};
  const voter = propText(properties.Voter);
  const answersText = propText(properties.Answers);
  if (!voter || !answersText) return null;

  try {
    return {
      id: page.id,
      voter,
      answers: JSON.parse(answersText),
      createdAt: properties.CreatedAt && properties.CreatedAt.date
        ? properties.CreatedAt.date.start
        : page.created_time
    };
  } catch {
    return null;
  }
}

function normalizeVote(vote) {
  if (!vote || typeof vote !== "object") return null;
  const voter = clean(vote.voter, 80);
  if (!voter || !vote.answers || typeof vote.answers !== "object") return null;

  const answers = {};
  for (const [questionId, answer] of Object.entries(vote.answers)) {
    const cleanQuestionId = clean(questionId, 180);
    const cleanAnswer = clean(answer, 80);
    if (cleanQuestionId && cleanAnswer) answers[cleanQuestionId] = cleanAnswer;
  }

  return {
    id: clean(vote.id, 120) || undefined,
    voter,
    answers,
    createdAt: clean(vote.createdAt, 40) || new Date().toISOString()
  };
}

function propText(property) {
  if (!property) return "";
  if (property.type === "title") {
    return (property.title || []).map(part => part.plain_text || "").join("");
  }
  if (property.type === "rich_text") {
    return (property.rich_text || []).map(part => part.plain_text || "").join("");
  }
  return "";
}

function title(value) {
  return { title: [{ text: { content: truncate(value, 2000) } }] };
}

function richText(value) {
  return { rich_text: [{ text: { content: truncate(value, 2000) } }] };
}

function truncate(value, length) {
  return String(value || "").slice(0, length);
}

function clean(value, length) {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, length);
}

function json(statusCode, body) {
  return {
    statusCode,
    headers,
    body: statusCode === 204 ? "" : JSON.stringify(body)
  };
}
