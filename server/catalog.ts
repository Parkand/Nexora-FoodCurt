import {db,objects} from './db';import type {Stall,Dish,Settings} from '../domain/types';
export const settingsDefault:Settings={zones:[],seconds:30,tries:3,sms:2,threshold:3,capacity:3};
export async function catalog(){const [dishes,stalls,settings]=await Promise.all([db.query('SELECT data FROM dishes ORDER BY id'),objects<Stall>('stall'),objects<Settings>('settings')]);return {dishes:dishes.rows.map(r=>r.data as Dish),stalls:stalls.map(({id,name,until,members})=>({id,name,until,members})),settings:settings[0]||settingsDefault}}
