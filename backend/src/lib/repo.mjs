import {
  GetCommand,
  PutCommand,
  QueryCommand,
  TransactWriteCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import { ddb } from './ddb.mjs';

const table = () => process.env.TABLE_NAME;
const treeKey = (treeId) => ({ PK: `TREE#${treeId}`, SK: 'META' });

/** True si la escritura falló por una condición (ítem existente, límite alcanzado, etc.). */
export function isConditionFailure(err) {
  if (err?.name === 'ConditionalCheckFailedException') return true;
  return (
    err?.name === 'TransactionCanceledException' &&
    !!err.CancellationReasons?.some((r) => r.Code === 'ConditionalCheckFailed')
  );
}

export async function getMeta(treeId) {
  const { Item } = await ddb.send(
    new GetCommand({ TableName: table(), Key: treeKey(treeId), ConsistentRead: true }),
  );
  return Item ?? null;
}

export async function listOrnaments(treeId) {
  const items = [];
  let ExclusiveStartKey;
  do {
    const page = await ddb.send(
      new QueryCommand({
        TableName: table(),
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk)',
        ExpressionAttributeValues: { ':pk': `TREE#${treeId}`, ':sk': 'ORN#' },
        ExclusiveStartKey,
      }),
    );
    items.push(...page.Items);
    ExclusiveStartKey = page.LastEvaluatedKey;
  } while (ExclusiveStartKey);
  return items;
}

/** Crea el árbol (y su Esfera Dorada, si aplica). Falla con condición si el id ya existe. */
export async function createTree(meta, goldenOrnament) {
  const guard = 'attribute_not_exists(PK)';
  if (!goldenOrnament) {
    await ddb.send(new PutCommand({ TableName: table(), Item: meta, ConditionExpression: guard }));
    return;
  }
  await ddb.send(
    new TransactWriteCommand({
      TransactItems: [
        { Put: { TableName: table(), Item: meta, ConditionExpression: guard } },
        { Put: { TableName: table(), Item: goldenOrnament } },
      ],
    }),
  );
}

export async function updateMeta(treeId, fields) {
  const names = {};
  const values = {};
  const sets = Object.entries(fields).map(([key, value], i) => {
    names[`#f${i}`] = key;
    values[`:v${i}`] = value;
    return `#f${i} = :v${i}`;
  });
  await ddb.send(
    new UpdateCommand({
      TableName: table(),
      Key: treeKey(treeId),
      UpdateExpression: `SET ${sets.join(', ')}`,
      ConditionExpression: 'attribute_exists(PK)',
      ExpressionAttributeNames: names,
      ExpressionAttributeValues: values,
    }),
  );
}

/** Inserta el adorno e incrementa el contador de forma atómica, respetando el tope por árbol. */
export async function addOrnament(treeId, ornament, max) {
  await ddb.send(
    new TransactWriteCommand({
      TransactItems: [
        {
          Update: {
            TableName: table(),
            Key: treeKey(treeId),
            UpdateExpression: 'ADD ornamentCount :one',
            ConditionExpression: 'attribute_exists(PK) AND ornamentCount < :max',
            ExpressionAttributeValues: { ':one': 1, ':max': max },
          },
        },
        { Put: { TableName: table(), Item: ornament } },
      ],
    }),
  );
}

/** Marca la pista de un adorno anónimo como desbloqueada. Devuelve el ítem actualizado. */
export async function unlockHint(treeId, ornamentId) {
  const { Attributes } = await ddb.send(
    new UpdateCommand({
      TableName: table(),
      Key: { PK: `TREE#${treeId}`, SK: `ORN#${ornamentId}` },
      UpdateExpression: 'SET hintUnlocked = :t',
      ConditionExpression: 'attribute_exists(PK) AND anonymous = :t',
      ExpressionAttributeValues: { ':t': true },
      ReturnValues: 'ALL_NEW',
    }),
  );
  return Attributes;
}
